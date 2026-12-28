FROM python:3.12-slim

WORKDIR /app

COPY . .

RUN mkdir -p /data/uploads/contests

ENV HOST=0.0.0.0
ENV PORT=8765
ENV PROMTALE_DATA_DIR=/data
ENV PYTHONUNBUFFERED=1

EXPOSE 8765

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8765/health', timeout=3)" || exit 1

CMD ["python", "server.py"]
