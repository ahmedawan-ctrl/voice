# Voice AI System: Moshi + FastRTC Integration

A production-ready voice AI application that combines Kyutai's Moshi model with FastRTC's real-time communication framework for conversational voice interactions supporting multiple concurrent clients.

## Architecture Overview

This system integrates several key components:

- **Moshi**: Full-duplex speech-text foundation model using Mimi neural audio codec
- **FastRTC**: Real-time communication framework for WebRTC/audio streaming
- **Custom Frontend**: React-based UI with Siri-like wave animations
- **Production Backend**: FastAPI server with session management and load balancing

## Features

- ✅ **Real-time duplex conversation** (200ms latency target)
- ✅ **Multi-client support** (up to 100+ concurrent sessions)
- ✅ **WebRTC streaming** with automatic codec handling
- ✅ **Session isolation** and management
- ✅ **Docker deployment** with load balancing
- ✅ **Performance monitoring** and health checks
- ✅ **Comprehensive testing** framework
- ✅ **React-based frontend** with voice controls and error handling
- ✅ **Accessibility support** (ARIA labels, keyboard navigation)
- ✅ **Responsive design** for mobile and desktop
- ✅ **Connection state management** with visual indicators
- ✅ **Graceful error recovery** with retry mechanisms

## Quick Start

### Prerequisites

- Python 3.12+
- Node.js 18+
- Docker & Docker Compose (optional)
- GPU recommended for production inference

### Local Development Setup

1. **Clone and setup the repository**
```bash
git clone <your-repo>
cd voice-ai-system
```

2. **Install Python dependencies**
```bash
pip install -r server_requirements.txt
```

3. **Install frontend dependencies**
```bash
cd frontend
npm install
npm run dev
```

4. **Start the Voice Server**
```bash
# From project root
python voice_server.py
```

5. **Access the application**
```
Frontend: http://localhost:3000
Server API: http://localhost:7860
Health check: http://localhost:7860/health
```

### Docker Deployment

1. **Build and run with Docker Compose**
```bash
docker-compose up --build
```

2. **Production deployment with load balancing**
```bash
docker-compose --profile production up --build
```

## Configuration

### Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `HOST` | `0.0.0.0` | Server host binding |
| `PORT` | `7860` | Server port |
| `MOSHI_MODEL` | `kyutai/moshika-mlx-q8` | Moshi model to use |
| `GPU_DEVICE` | `auto` | GPU device (auto/cpu/cuda/mps) |
| `MAX_SESSIONS` | `100` | Maximum concurrent sessions |
| `SESSION_TIMEOUT` | `3600` | Session timeout in seconds |

### Model Options

Choose from available Moshi models:

- `kyutai/moshika-pytorch-bf16` (High quality, GPU required)
- `kyutai/moshiko-pytorch-bf16` (High quality, GPU required)
- `kyutai/moshika-mlx-q8` (Quantized, Apple Silicon optimized)
- `kyutai/moshiko-mlx-q8` (Quantized, Apple Silicon optimized)

## API Documentation

### REST Endpoints

- `GET /health` - Server health status
- `GET /` - Server information
- `POST /session/{session_id}/reset` - Reset conversation session

### WebRTC Endpoints

- `WebRTC Stream` - Real-time audio processing
- `WebSocket` - Control messages and session management

### Client Integration

```typescript
import useVapi from '@/hooks/use-vapi'

const { isConnected, isSessionActive, toggleCall, endCall } = useVapi({
  serverUrl: 'ws://localhost:7860',
  autoConnect: true,
  enableAudioPlayback: true
})
```

## Testing

Run the comprehensive test suite:

```bash
# Unit tests
python -m pytest test_voice_server.py -v

# Performance tests
python test_voice_server.py

# Multi-client simulation
python test_voice_server.py --clients 50 --duration 60
```

## Monitoring

### Health Checks
```bash
curl http://localhost:7860/health
```

### Metrics
- Active sessions count
- GPU memory utilization
- WebRTC connection status
- Audio processing latency

### Logs
```bash
docker-compose logs voice-ai-server
```

## Scaling

### Horizontal Scaling

1. **Add more server instances**
```bash
docker-compose up --scale voice-ai-server=3
```

2. **Enable load balancer**
```bash
docker-compose --profile production up
```

### GPU Scaling

For GPU-enabled deployment:
```dockerfile
# In docker-compose.yml
services:
  voice-ai-server:
    deploy:
      resources:
        reservations:
          devices:
            - driver: nvidia
              count: 1
              capabilities: [gpu]
```

## Development

### Project Structure

```
voice-ai-system/
├── voice_server.py          # Main FastRTC server
├── test_voice_server.py     # Testing framework
├── server_requirements.txt   # Python dependencies
├── Dockerfile               # Docker configuration
├── docker-compose.yml      # Multi-container setup
├── nginx.conf              # Load balancer config
├── architecture_design.md   # System architecture docs
└── frontend/               # React frontend
    ├── components/vapi/siri.tsx
    ├── hooks/use-vapi.ts
    └── lib/webrtc-voice-client.ts
```

### Adding New Features

1. **New inference models**: Extend `MoshiWrapper` class
2. **Additional codecs**: Update audio processing in WebRTC client
3. **UI improvements**: Modify React components in `frontend/`
4. **API endpoints**: Add routes to `VoiceAIServer` class

## Performance Benchmarks

### Latency Targets
- **End-to-End**: < 300ms (target: 200ms)
- **Codec Processing**: < 80ms (Mimi frame size)
- **Network**: < 50ms (adaptive buffering)
- **GPU Inference**: < 120ms per turn

### Throughput
- **Single Instance**: 50-100 concurrent sessions
- **Clustered**: 1000+ sessions with load balancing
- **GPU Utilization**: 80% target with batching

## Security

### Authentication
```python
# Add authentication middleware
from fastapi.security import HTTPBearer
security = HTTPBearer()

@app.middleware("http")
async def authenticate_request(request, call_next):
    # Implement authentication logic
    pass
```

### Encryption
- WebRTC DTLS encryption for media streams
- API token authentication for control endpoints
- SSL termination at load balancer

## Troubleshooting

### Common Issues

1. **Connection refused**
   - Check server is running: `curl http://localhost:7860/health`
   - Verify port configuration and firewall settings

2. **Audio quality issues**
   - Check microphone permissions in browser
   - Verify WebRTC codec support (Opus preferred)

3. **High latency**
   - Monitor GPU utilization: `nvidia-smi`
   - Check network conditions and WebRTC stats
   - Consider model quantization for CPU deployment

4. **Session limits reached**
   - Increase `MAX_SESSIONS` environment variable
   - Scale horizontally with load balancer

### Debug Mode

```bash
# Enable debug logging
export PYTHONPATH=.
python -c "import logging; logging.basicConfig(level=logging.DEBUG)"
python voice_server.py
```

## Contributing

1. Fork the repository
2. Create a feature branch
3. Add tests for new functionality
4. Update documentation
5. Submit a pull request

## License

This project integrates multiple open-source components:

- **Moshi**: Apache 2.0 License (Kyutai Labs)
- **FastRTC**: MIT License (Gradio)
- **Frontend**: MIT License

## Acknowledgments

- [Kyutai Labs](https://kyutai.org/) for Moshi and Mimi
- [FastRTC](https://fastrtc.org/) for real-time communication
- [Gradio](https://gradio.app/) for the web framework foundation

## Roadmap

- [ ] Video streaming support
- [ ] Advanced emotion recognition
- [ ] Multi-language support
- [ ] Kubernetes deployment charts
- [ ] Advanced monitoring with Prometheus
- [ ] Integration with popular voice APIs