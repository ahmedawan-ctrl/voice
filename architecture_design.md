# Production Voice AI System Architecture: Moshi + FastRTC Integration

## Overview
A comprehensive architecture for a production-level voice AI application that leverages Moshi's full-duplex dialog capabilities with FastRTC's real-time communication framework, supporting multiple concurrent clients with low-latency voice processing.

## Current Analysis Summary

### Moshi Capabilities (Analyzed ✅)
- **Full-duplex spoken dialogue** with 200ms latency
- **Mimi codec**: 24kHz → 12.5Hz representation (80ms frames, 1.1kbps)
- **Multi-implementation**: PyTorch (research), MLX (on-device), Rust (production)
- **Model variants**: Moshika (female), Moshiko (male) voices
- **Quantization support**: int4, int8, bf16 for different backends
- **Streaming architecture** with audio and text token prediction

### FastRTC Capabilities (Analyzed ✅)
- **Real-time WebRTC/Websocket streaming**
- **Built-in voice detection** and turn-taking
- **Multi-modal support**: audio, video, text
- **FastAPI mountable** for custom backends
- **Existing Moshi integration** (talk-to-moshi demo)
- **Load balancing ready** for scalability

### User Frontend Analysis (Analyzed ✅)
- **Current**: WebSocket-based implementation (not WebRTC)
- **Components**: Siri-wave UI, voice agent client, real-time audio streaming
- **Sample rate handling**: 24kHz audio processing
- **Basic session management** with connection status

## Core Integration Points Identified ✅

### Compatibility Assessment
- ✅ **Audio Format**: Moshi Mimi (24kHz) aligns with FastRTC standards
- ✅ **Latency**: FastRTC's low-latency streaming matches Moshi's 200ms target
- ✅ **Streaming**: Both support real-time bidirectional audio
- ✅ **Codec**: Mimi's efficient compression compatible with WebRTC audio

### Potential Challenges
- ⚠️ **Codec Sync**: Need to ensure Mimi's 12.5Hz representation doesn't conflict with WebRTC's Opus/24kHz expectation
- ⚠️ **Server Architecture**: Moshi Python server uses Gradio; need FastRTC FastAPI mount
- ⚠️ **State Management**: Multi-client sessions require careful Moshi instance management
- ⚠️ **Resource Usage**: Moshi 7B parameters need GPU optimization for concurrency

## Production Architecture Design

### Server-Side Architecture

```
                                        ┌─────────────────────────────────────────────┐
                                        │             Load Balancer                    │
                                        │       (NGINX / Traefik / AWS ALB)          │
                                        └─────────────────┬───────────────────────────┘
                                                          │
                            ┌─────────────────────────────┼─────────────────────────────┐
                            │                             │                             │
    ┌───────────────────────▼─────────────┐ ┌─────────────▼─────────────┐ ┌─────────────▼─────────────┐
    │     FastRTC Server Instance 1       │ │     FastRTC Server 2      │ │     FastRTC Server N      │
    │   ┌─────────────────────────────┐   │ │   ┌─────────────────────┐  │ │   ┌─────────────────────┐  │
    │   │   WebRTC Connection Mgr    │   │ │   │   WebRTC Conn Mgr    │  │ │   │   WebRTC Conn Mgr    │  │
    │   └─────────────┬───────────────┘   │ │   └─────────┬───────────┘  │ │   └─────────┬───────────┘  │
    │                 │                   │ │             │               │ │             │               │
    │   ┌─────────────▼─────────────┐     │ │   ┌─────────▼───────────┐   │ │   ┌─────────▼───────────┐   │
    │   │    Moshi Inference       │     │ │   │    Moshi Inference  │   │ │   │    Moshi Inference  │   │
    │   │   ┌─────┐   ┌─────┐   │   │     │ │   │   ┌─────┐   ┌─────┐│   │ │   │   ┌─────┐   ┌─────┐│   │
    │   │   │Mimi│   │7B LM│   │   │     │ │   │   │Mimi│   │7B LM││   │ │   │   │Mimi│   │7B LM││   │
    │   │   └─────┘   └─────┘   │   │     │ │   │   └─────┘   └─────┘│   │ │   │   └─────┘   └─────┘│   │
    │   └───────────────────────┘     │   │   └─────────────────────┘  │ │   └─────────────────────┘  │
    └─────────────────────────────────┘   └─────────────────────────────┘ └─────────────────────────────┘
                                              │                                      │
                                              └────────┬─────────────────────────────┘
                                                       │
                                        ┌──────────────▼──────────────┐
                                        │     Shared Database          │
                                        │   (Session State, Logs)      │
                                        └───────────────────────────────┘
```

#### FastRTC Server Implementation

```python
from fastrtc import Stream, ReplyOnPause, get_twilio_turn_credentials
from moshi import MoshiInference # Assuming Moshi Python interface
import torch
import asyncio

class MoshiRTCApp:
    def __init__(self):
        self.moshi = MoshiInference(
            model_path="kyutai/moshika-mlx-q8",
            device="cuda" if torch.cuda.is_available() else "cpu"
        )
        self.active_sessions = {}

    def handle_audio_stream(self, audio_chunk):
        """FastRTC Stream handler for Moshi inference"""
        # Convert WebRTC audio (24kHz, Opus) to Mimi format
        mimi_encoded = self.moshi.encode_audio(audio_chunk)
        
        # Run dual-stream inference (user + agent)
        agent_response = self.moshi.generate_dialogue(mimi_encoded)
        
        # Decode response for WebRTC transmission
        response_audio = self.moshi.decode_audio(agent_response)
        
        yield response_audio

# Initialize FastRTC stream with Moshi handler
stream = Stream(
    handler=ReplyOnPause(app.handle_audio_stream),
    modality="audio",
    mode="send-receive",
    rtc_configuration=get_twilio_turn_credentials()
)
```

#### Multi-Client Session Management

```python
# FastAPI app with session isolation
sessions = {}  # webrtc_id -> MoshiInstance

@app.websocket("/ws/audio/{session_id}")
async def websocket_audio_endpoint(websocket, session_id):
    if session_id not in sessions:
        sessions[session_id] = MoshiInference()
    
    moshi_instance = sessions[session_id]
    # Handle WebRTC negotiation for session
```

### Client-Side Architecture

#### Updated Frontend Implementation

```typescript
// Replace WebSocket with WebRTC via FastRTC
import { Stream, get_twilio_turn_credentials } from "@fastrtc/frontend";

class VoiceRTCClient {
  private rtcConnection: RTCPeerConnection;
  private stream: Stream;
  
  constructor() {
    this.stream = new Stream({
      modality: "audio",
      mode: "send-receive",
      rtcConfiguration: await get_twilio_turn_credentials()
    });
  }
  
  async startAudioSession() {
    // FastRTC handles WebRTC connection establishment
    await this.stream.start();
    
    // Get audio track from microphone
    const audioStream = await navigator.mediaDevices.getUserMedia({
      audio: { sampleRate: 24000 }
    });
    
    // Add track to WebRTC connection
    audioStream.getTracks().forEach(track => {
      this.stream.addTrack(track, 'user_audio');
    });
  }
}
```

### Data Flow Architecture

```
Client 1 Audio ──► WebRTC Connection ──► FastRTC Server ──► Moshi Encoder
      ▲                                   ▲
      │                                   │
      └──── WebRTC Connection ── Hoshi Response Decoder ──► Audio Output

┌───────┐    ┌───────┐    ┌───────┐    ┌───────┐    ┌───────┐
│User   │    │FastRTC│    │Moshi  │    │Moshi  │    │FastRTC│
│Speech │───►│Stream │───►│Encode │───►│Infer  │───►│Stream │
│24kHz  │    │Handler│    │to Mimi│    │+ Text │    │to     │
│Opus   │    │       │    │12.5Hz │    │Monolog│    │WebRTC │
└───────┘    └───────┘    └───────┘    └───────┘    └───────┘
```

### Scalability Considerations

#### Horizontal Scaling Strategy
- **Session Affinity**: Load balancer routes based on session ID
- **GPU Resource Pooling**: Share MLX/MPS acceleration across instances
- **Database Sharding**: Partition session state by session ID prefix
- **Auto-scaling**: Monitor GPU utilization for instance scaling

#### Performance Optimizations
```python
# Batching multiple sessions
@dataclass
class BatchedMoshiRequest:
    session_ids: list[str]
    audio_chunks: torch.Tensor
    timestamps: list[float]

async def batched_inference(requests: list[BatchedMoshiRequest]):
    # Vectorized processing across multiple sessions
    batched_input = torch.stack([req.audio_chunks for req in requests])
    batched_output = await self.moshi.batched_generate(batched_input)
    
    return [
        MoshiResponse(sess_id, output_chunk) 
        for sess_id, output_chunk in zip(requests.session_ids, batched_output)
    ]
```

### Error Handling & Fault Tolerance

#### Connection Recovery
- **WebRTC ICE Restart**: Automatic connection recovery
- **Session Persistence**: Resume conversation state after disruption
- **Graceful Degradation**: Fallback to WebSocket if WebRTC fails

#### Inference Fault Management
```python
class FaultTolerantMoshi:
    def __init__(self, primary_model_path, fallback_model_path=None):
        self.models = []
        try:
            self.models.append(MoshiInference(primary_model_path))
            if fallback_model_path:
                self.models.append(MoshiInference(fallback_model_path))
        except Exception as e:
            logger.error(f"Model initialization failed: {e}")
    
    async def infer_with_fallback(self, audio):
        for i, model in enumerate(self.models):
            try:
                return await model.generate(audio)
            except Exception as e:
                if i == len(self.models) - 1:
                    raise e
                logger.warning(f"Model {i} failed, trying fallback: {e}")
```

### Security & Authentication

#### End-to-End Security
- **WebRTC DTLS**: Encrypted media transport
- **API Key Authentication**: Session-based access control
- **Rate Limiting**: Per-client conversation limits
- **Audio Sanitization**: Prevent audio injection attacks

#### Session Management
```python
class SecureVoiceSession:
    def __init__(self, user_id: str, session_token: str):
        self.user_id = user_id
        self.token = session_token
        self.created_at = time.time()
        self.last_activity = time.time()
        
    def validate(self) -> bool:
        # Check token expiration, user permissions, etc.
        return time.time() - self.created_at < SESSION_TIMEOUT
```

### Deployment Strategy

#### Docker Implementation
```dockerfile
FROM nvidia/cuda:12.2-runtime-ubuntu22.04

# Install Moshi and dependencies
RUN pip install moshi[mlx] fastrtc fastapi uvicorn

# GPU acceleration with MLX
ENV PYTORCH_ENABLE_MPS_FALLBACK=1

EXPOSE 7860 8080
CMD ["python", "server.py"]
```

#### Kubernetes Deployment
```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: voice-ai-service
spec:
  replicas: 3
  selector:
    matchLabels:
      app: voice-ai
  template:
    spec:
      containers:
      - name: voice-ai
        image: voice-ai:v1.0
        resources:
          limits:
            nvidia.com/gpu: 1
        ports:
        - containerPort: 7860
```

### Performance Targets & Benchmarks

#### Latency Requirements
- **End-to-End**: < 300ms (target: 200ms Moshi + 80ms WebRTC)
- **Codec Overhead**: Mimi 80ms frame processing
- **Network Buffer**: 50ms adaptive buffering
- **Processing**: GPU-accelerated inference < 120ms per turn

#### Concurrency Targets
- **Single Instance**: 50-100 concurrent sessions
- **Clustered**: 1000+ sessions with load balancing
- **GPU Utilization**: 80% target with batching
- **Memory**: < 8GB per session with quantization

### Testing & Validation Strategy

#### Unit Testing
```python
def test_moshi_integration():
    app = MoshiRTCApp()
    audio = generate_test_audio(24_000, 1.0)  # 1 second
    response = app.handle_audio_stream(audio)
    assert len(response) > 0
    assert response.sample_rate == 24_000
```

#### Load Testing
- **Gradual Ramp**: 1 → 100 concurrent sessions
- **Stress Test**: 200 simultaneous conversations
- **Network Variability**: Simulate 3G/4G conditions
- **GPU Memory**: Monitor VRAM utilization

#### Multi-Client Scenarios
- **Cross-Talk Prevention**: Ensure session isolation
- **Resource Fairness**: Equal GPU/memory allocation
- **Connection Recovery**: Test disconnections/reconnections
- **Quality Consistency**: Compare single vs multi-client audio quality

## Implementation Roadmap

### Phase 1: Core Integration (Week 1-2)
1. Set up Moshi inference with FastRTC Stream handler
2. Implement basic WebRTC connection management
3. Integrate user's frontend with FastRTC SDK

### Phase 2: Scalability (Week 3-4)
1. Implement session management and isolation
2. Add load balancing and horizontal scaling
3. Optimize GPU resource utilization with batching

### Phase 3: Production Hardening (Week 5-6)
1. Comprehensive error handling and fault tolerance
2. Security hardening and authentication
3. Monitoring and logging implementation

### Phase 4: Testing & Deployment (Week 7-8)
1. End-to-end testing for multi-client scenarios
2. Performance benchmarking and optimization
3. Docker/Kubernetes deployment configuration

This architecture provides a solid foundation for a production-level voice AI system with Moshi and FastRTC, balancing performance, scalability, and maintainability while leveraging the best capabilities of both frameworks.