FROM python:3.12-alpine
WORKDIR /app
COPY server.py /app/server.py
COPY *.html *.css *.js /app/public/
COPY transcripts/ /app/public/transcripts/
RUN rm -rf /app/public/transcripts/raw
ENV PORT=8080 DATA_DIR=/data PYTHONUNBUFFERED=1
EXPOSE 8080
CMD ["python", "/app/server.py"]
