FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends python3 python3-venv ffmpeg ca-certificates && rm -rf /var/lib/apt/lists/* \
 && python3 -m venv /opt/yt-dlp \
 && /opt/yt-dlp/bin/pip install --no-cache-dir "yt-dlp[default]"
RUN /opt/yt-dlp/bin/yt-dlp --version && ffmpeg -version
ENV PATH="/opt/yt-dlp/bin:${PATH}" PORT=8080
WORKDIR /app
COPY server.mjs rules.mjs ./
USER node
EXPOSE 8080
CMD ["node","server.mjs"]
