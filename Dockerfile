# Voice AI Server Dockerfile
# Multi-stage build for optimal image size

# Build stage
FROM python:3.12-slim AS builder

RUN rm -rf /etc/apt/sources.list.d/* && \
    echo "deb http://cdn-fastly.deb.debian.org/debian trixie main" > /etc/apt/sources.list && \
    apt-get update && apt-get install -y --no-install-recommends \
    build-essential \
    cmake \
    git \
    libssl-dev \
    pkg-config \
 && rm -rf /var/lib/apt/lists/*

# Set working directory
WORKDIR /app

# Copy requirements and install Python dependencies
COPY server_requirements.txt .
RUN pip install --no-cache-dir -r server_requirements.txt

# Install Moshi from PyPI
RUN pip install --no-cache-dir moshi

# Production stage
FROM python:3.12-slim

RUN rm -rf /etc/apt/sources.list.d/* && \
    echo "deb http://cdn-fastly.deb.debian.org/debian trixie main" > /etc/apt/sources.list && \
    apt-get update && apt-get install -y --no-install-recommends \
    libssl3 \
    ca-certificates \
    curl \
 && rm -rf /var/lib/apt/lists/*

# Create non-root user
RUN useradd --create-home --shell /bin/bash voiceai

# Set working directory
WORKDIR /app

# Copy installed packages from builder
COPY --from=builder /usr/local/lib/python3.12/site-packages /usr/local/lib/python3.12/site-packages
COPY --from=builder /usr/local/bin /usr/local/bin

# Copy application code
COPY voice_server.py .
COPY server_requirements.txt .

# Set ownership
RUN chown -R voiceai:voiceai /app

# Switch to non-root user
USER voiceai

# Environment variables
ENV PYTHONUNBUFFERED=1 \
    PYTHONPATH=/app \
    HOST=0.0.0.0 \
    PORT=7860 \
    MOSHI_MODEL=kyutai/moshika-pytorch-bf16 \
    GPU_DEVICE=cpu \
    MAX_SESSIONS=100 \
    SESSION_TIMEOUT=3600

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=60s --retries=3 \
    CMD curl -f http://localhost:7860/health || exit 1

# Expose port
EXPOSE 7860

# Run the application
CMD ["python", "voice_server.py"]
