"""本机原型服务。只处理用户选取的短音频，不写入录音文件。"""
import sys
from pathlib import Path
ROOT = Path(__file__).resolve().parent
sys.path.insert(0,str(ROOT/".deps"))
from threading import Lock
from functools import lru_cache
import subprocess
import numpy as np
import imageio_ffmpeg

import uvicorn
from fastapi import FastAPI, Request, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from starlette.concurrency import run_in_threadpool

app=FastAPI()
busy=Lock()
SR=16000
MAX_SECONDS=90
MAX_BYTES=15*1024*1024


@lru_cache(maxsize=1)
def recognizer():
    folder=ROOT/"asr/model"
    if not all((folder/item).is_file() for item in ("model.int8.onnx","tokens.txt")):
        raise HTTPException(503,"公开版未附识别模型，请按 README 配置本地 SenseVoice。")
    import sherpa_onnx
    return sherpa_onnx.OfflineRecognizer.from_sense_voice(
        model=str(folder/"model.int8.onnx"),tokens=str(folder/"tokens.txt"),
        num_threads=2,language="zh",use_itn=True)


def transcribe(blob):
    command=[imageio_ffmpeg.get_ffmpeg_exe(),"-nostdin","-loglevel","error",
             "-protocol_whitelist","pipe","-i","pipe:0","-vn","-t",str(MAX_SECONDS+1),
             "-ac","1","-ar",str(SR),"-f","s16le","pipe:1"]
    try:
        audio=subprocess.run(command,input=blob,capture_output=True,timeout=20,check=True).stdout
    except subprocess.SubprocessError:
        raise HTTPException(422,"音频解码失败，请换用 WAV 或 MP3。") from None
    samples=np.frombuffer(audio,dtype="<i2").astype(np.float32)/32768
    if not SR//4<=len(samples)<=SR*MAX_SECONDS:
        raise HTTPException(422,"请选用 0.25 至 90 秒的音频。")
    segments=[]
    start=0
    while start<len(samples):
        end=min(start+SR*15,len(samples))
        if end<len(samples):
            # 在候选边界前 3 秒寻找低能量帧，减少切断词语。
            frames=samples[end-3*SR:end].reshape(-1,320)
            end=end-3*SR+320*(int(np.argmin(np.mean(frames**2,axis=1)))+1)
        chunk=samples[start:end]
        if np.max(np.abs(chunk))>0.003:
            model=recognizer()
            stream=model.create_stream()
            stream.accept_waveform(SR,chunk)
            model.decode_stream(stream)
            text=stream.result.text.strip()
            if text:
                segments.append(dict(start=round(start/SR,2),end=round(end/SR,2),text=text))
        start=end
    if not segments:
        raise HTTPException(422,"未识别到语音，请检查录音。")
    return {"segments":segments}


@app.post("/api/transcribe")
async def recognize(request:Request):
    if request.headers.get("origin") not in ("http://127.0.0.1:5174","http://localhost:5174"):
        raise HTTPException(403,"请从本地日报页面发起请求")
    data=bytearray()
    async for part in request.stream():
        if len(data)+len(part)>MAX_BYTES:
            raise HTTPException(413,"音频不能超过 15 MB")
        data.extend(part)
    if not busy.acquire(False):
        raise HTTPException(429,"已有音频正在处理，请稍后再试。")
    try:
        return await run_in_threadpool(transcribe,bytes(data))
    finally:
        busy.release()


app.mount("/assets",StaticFiles(directory=ROOT/"dist/assets",check_dir=False),name="assets")
@app.get("/{path:path}")
def page(path:str):
    return FileResponse(ROOT/"dist/index.html")


if __name__=="__main__":
    uvicorn.run(app,host="127.0.0.1",port=5174)
