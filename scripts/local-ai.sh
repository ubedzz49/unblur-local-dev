#!/bin/sh
# Starts the local AI fallbacks on this Mac: Ollama (bge-m3 embeddings, qwen2.5:7b for notes and subject reranking)
# and whisper.cpp's server for transcripts. The services only use them when Cloudflare fails,
# e.g. once the free daily allowance is used up. Needs: brew install ollama whisper-cpp
set -e
MODEL_DIR="$HOME/.unblur/models"
WHISPER_MODEL="$MODEL_DIR/ggml-small.en.bin"
# voice activity detection: skips silence, where Whisper otherwise invents words ("Thank you.")
VAD_MODEL="$MODEL_DIR/ggml-silero-v5.1.2.bin"
mkdir -p "$MODEL_DIR" "$HOME/.unblur/logs"

brew services start ollama > /dev/null
until curl -sf http://127.0.0.1:11434/api/version > /dev/null; do sleep 1; done
for m in bge-m3 qwen2.5:7b; do ollama list | grep -q "^$m" || ollama pull "$m"; done

[ -f "$WHISPER_MODEL" ] || curl -sL -o "$WHISPER_MODEL" https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-small.en.bin
[ -f "$VAD_MODEL" ] || curl -sL -o "$VAD_MODEL" https://huggingface.co/ggml-org/whisper-vad/resolve/main/ggml-silero-v5.1.2.bin
if ! curl -s -o /dev/null http://127.0.0.1:8090/; then
  nohup whisper-server -m "$WHISPER_MODEL" --host 127.0.0.1 --port 8090 \
    --inference-path /v1/audio/transcriptions --convert --vad --vad-model "$VAD_MODEL" > "$HOME/.unblur/logs/whisper-server.log" 2>&1 &
  until curl -s -o /dev/null http://127.0.0.1:8090/; do sleep 1; done
fi
echo "local AI fallbacks running: ollama :11434, whisper :8090"
