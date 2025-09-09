#!/usr/bin/env python3
"""
Voice AI Server: FastRTC + Moshi Integration
Production-ready server for real-time voice conversations
"""

import asyncio
import logging
import os
import signal
import sys
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple, Union

import numpy as np
import torch
import uvicorn
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, WebSocket
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import HTMLResponse
from numpy.typing import NDArray

# FastRTC imports
from fastrtc import (
    ReplyOnPause,
    Stream,
    get_current_context,
    get_twilio_turn_credentials,
    reply_on_stopwords,
)

# Moshi imports (need to be installed)
try:
    from moshi import MoshiInference
except ImportError:
    print("WARNING: Moshi not installed. Install with: pip install moshi[mlx]")
    MoshiInference = None

# Logging setup
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

# Load environment variables
load_dotenv()

# Configuration
class ServerConfig:
    HOST: str = os.getenv("HOST", "0.0.0.0")
    PORT: int = int(os.getenv("PORT", "7860"))
    MOSHI_MODEL: str = os.getenv("MOSHI_MODEL", "kyutai/moshika-mlx-q8")
    GPU_DEVICE: str = os.getenv("GPU_DEVICE", "auto")
    MAX_SESSIONS: int = int(os.getenv("MAX_SESSIONS", "100"))
    SESSION_TIMEOUT: int = int(os.getenv("SESSION_TIMEOUT", "3600"))
    SAMPLE_RATE: int = 24000
    AUDIO_FORMAT: str = "int16"


class VoiceSession:
    """Represents an active voice conversation session"""

    def __init__(self, session_id: str, moshi_model: 'MoshiWrapper'):
        self.session_id = session_id
        self.moshi_model = moshi_model
        self.created_at = asyncio.get_event_loop().time()
        self.last_activity = self.created_at
        self.message_count = 0
        self.conversation_history: List[Dict[str, Any]] = []

    def update_activity(self):
        """Update last activity timestamp"""
        self.last_activity = asyncio.get_event_loop().time()

    def is_expired(self, timeout: int) -> bool:
        """Check if session has expired"""
        current_time = asyncio.get_event_loop().time()
        return (current_time - self.last_activity) > timeout

    def add_to_history(self, role: str, content: str, audio_data: Optional[bytes] = None):
        """Add message to conversation history"""
        self.conversation_history.append({
            "role": role,
            "content": content,
            "timestamp": self.last_activity,
            "audio_data": audio_data,
            "message_id": self.message_count
        })
        self.message_count += 1


class MoshiWrapper:
    """Wrapper for Moshi inference with error handling and resource management"""

    def __init__(self, model_path: str, device: str = "auto"):
        self.model_path = model_path
        self.device = self._select_device(device)
        self.model = None
        self._load_model()

    def _select_device(self, device: str) -> str:
        """Select appropriate device for inference"""
        if device == "auto":
            if torch.cuda.is_available():
                return "cuda"
            elif torch.backends.mps.is_available():
                return "mps"
            else:
                return "cpu"
        return device

    def _load_model(self):
        """Load Moshi model with error handling"""
        try:
            if MoshiInference is None:
                raise ImportError("Moshi not installed")

            logger.info("Loading Moshi model: %s on %s", self.model_path, self.device)

            if self.device == "cuda":
                # Set CUDA memory management
                torch.cuda.set_per_process_memory_fraction(0.8)

            self.model = MoshiInference.from_pretrained(
                self.model_path,
                device=self.device
            )

            logger.info("Moshi model loaded successfully")

        except Exception as e:
            logger.error("Failed to load Moshi model: %s", str(e))
            raise

    async def encode_audio(self, audio: NDArray[np.int16], sample_rate: int = 24000) -> bytes:
        """Encode audio using Mimi codec"""
        try:
            if self.model is None:
                raise RuntimeError("Model not loaded")

            # Ensure correct format
            if audio.dtype != np.int16:
                audio = (audio * 32767).astype(np.int16)

            # Encode using Mimi
            encoded = self.model.encode_audio_to_mimi(audio, sample_rate)
            return encoded

        except Exception as e:
            logger.error("Audio encoding error: %s", str(e))
            raise

    async def decode_audio(self, mimi_data: bytes, sample_rate: int = 24000) -> NDArray[np.int16]:
        """Decode Mimi-encoded audio back to PCM"""
        try:
            if self.model is None:
                raise RuntimeError("Model not loaded")

            decoded = self.model.decode_mimi_to_audio(mimi_data, sample_rate)
            return decoded.astype(np.int16)

        except Exception as e:
            logger.error("Audio decoding error: %s", str(e))
            raise

    async def generate_response(
        self,
        user_audio: NDArray[np.int16],
        conversation_history: Optional[List[Dict[str, Any]]] = None,
        sample_rate: int = 24000
    ) -> Tuple[NDArray[np.int16], Dict[str, Any]]:
        """Generate full-duplex response given user audio"""
        try:
            if self.model is None:
                raise RuntimeError("Model not loaded")

            # Encode user audio
            user_encoded = await self.encode_audio(user_audio, sample_rate)

            # Generate response (Moshi handles dual-stream processing)
            response_data = self.model.generate_dual_stream(
                user_encoded,
                conversation_context=conversation_history or []
            )

            # Decode agent response
            agent_audio = await self.decode_audio(
                response_data["agent_audio"],
                sample_rate
            )

            return agent_audio, response_data

        except Exception as e:
            logger.error("Response generation error: %s", str(e))
            raise


class SessionManager:
    """Manages active voice sessions"""

    def __init__(self, config: ServerConfig):
        self.config = config
        self.sessions: Dict[str, VoiceSession] = {}
        self.moshi_wrapper = MoshiWrapper(
            config.MOSHI_MODEL,
            config.GPU_DEVICE
        )

    def create_session(self, session_id: str) -> VoiceSession:
        """Create new voice session"""
        if len(self.sessions) >= self.config.MAX_SESSIONS:
            raise HTTPException(503, "Maximum sessions reached")

        if session_id in self.sessions:
            logger.warning("Session %s already exists, reusing", session_id)
            return self.sessions[session_id]

        session = VoiceSession(session_id, self.moshi_wrapper)
        self.sessions[session_id] = session

        logger.info("Created session %s. Active sessions: %d",
                   session_id, len(self.sessions))
        return session

    def get_session(self, session_id: str) -> Optional[VoiceSession]:
        """Get existing session"""
        return self.sessions.get(session_id)

    def cleanup_expired_sessions(self):
        """Remove expired sessions"""
        current_time = asyncio.get_event_loop().time()
        expired = []

        for session_id, session in self.sessions.items():
            if session.is_expired(self.config.SESSION_TIMEOUT):
                expired.append(session_id)

        for session_id in expired:
            del self.sessions[session_id]
            logger.info("Cleaned up expired session: %s", session_id)

        if expired:
            logger.info("Active sessions: %d", len(self.sessions))


class VoiceAIServer:
    """Main application server"""

    def __init__(self):
        self.config = ServerConfig()
        self.session_manager = SessionManager(self.config)
        self.fastapp = FastAPI(
            title="Voice AI Server",
            description="Real-time voice conversations with Moshi + FastRTC",
            version="1.0.0"
        )

        self._setup_middleware()
        self._setup_routes()
        self._setup_lifecycle()

    def _setup_middleware(self):
        """Configure CORS and other middleware"""
        self.fastapp.add_middleware(
            CORSMiddleware,
            allow_origins=["*"],  # Configure in production
            allow_credentials=True,
            allow_methods=["*"],
            allow_headers=["*"],
        )

    def _setup_routes(self):
        """Configure API routes"""

        @self.fastapp.get("/health")
        async def health_check():
            """Health check endpoint"""
            return {
                "status": "healthy",
                "active_sessions": len(self.session_manager.sessions),
                "gpu_device": self.config.GPU_DEVICE
            }

        @self.fastapp.get("/")
        async def root():
            """Serve frontend if needed"""
            return {"message": "Voice AI Server is running"}

        @self.fastapp.post("/session/{session_id}/reset")
        async def reset_session(session_id: str):
            """Reset conversation session"""
            if session_id in self.session_manager.sessions:
                del self.session_manager.sessions[session_id]
                logger.info("Reset session: %s", session_id)
            return {"message": f"Session {session_id} reset"}

    def _setup_lifecycle(self):
        """Setup startup and shutdown handlers"""

        @asynccontextmanager
        async def lifespan(app: FastAPI):
            # Startup
            logger.info("Starting Voice AI Server...")
            logger.info("Configuration:")
            logger.info("  Host: %s", self.config.HOST)
            logger.info("  Port: %s", self.config.PORT)
            logger.info("  Moshi Model: %s", self.config.MOSHI_MODEL)
            logger.info("  Device: %s", self.config.GPU_DEVICE)
            logger.info("  Max Sessions: %s", self.config.MAX_SESSIONS)

            # Start cleanup task
            cleanup_task = asyncio.create_task(self._cleanup_task())

            yield

            # Shutdown
            logger.info("Shutting down Voice AI Server...")
            cleanup_task.cancel()
            try:
                await cleanup_task
            except asyncio.CancelledError:
                pass

        self.fastapp.router.lifespan_context = lifespan

    async def _cleanup_task(self):
        """Periodic cleanup of expired sessions"""
        while True:
            await asyncio.sleep(60)  # Cleanup every minute
            self.session_manager.cleanup_expired_sessions()


def create_voice_stream(server: VoiceAIServer) -> Stream:
    """Create FastRTC stream with Moshi audio handler"""

    async def handle_audio_stream(audio: Tuple[int, NDArray[np.int16]]):
        """Handle incoming audio stream and generate response"""
        try:
            context = get_current_context()
            session_id = context.webrtc_id or "default"

            # Get or create session
            session = server.session_manager.get_session(session_id)
            if session is None:
                session = server.session_manager.create_session(session_id)

            session.update_activity()

            sample_rate, audio_data = audio

            # Update session with user input
            session.add_to_history("user", "[audio input]", audio_data.tobytes())

            # Generate response with Moshi
            response_audio, metadata = await server.session_manager.moshi_wrapper.generate_response(
                audio_data,
                session.conversation_history,
                sample_rate
            )

            # Update session with agent response
            session.add_to_history("assistant", metadata.get("text", "[audio response]"), response_audio.tobytes())

            # Return audio response
            yield (sample_rate, response_audio)

        except Exception as e:
            logger.error("Audio stream processing error: %s", str(e))
            # Yield silence on error
            yield (24000, np.zeros(240, dtype=np.int16))

    # Create FastRTC stream
    stream = Stream(
        handler=ReplyOnPause(handle_audio_stream),
        modality="audio",
        mode="send-receive",
        rtc_configuration=get_twilio_turn_credentials(),
        ui_args={
            "title": "Moshi Voice AI",
            "description": "Real-time voice conversations",
        }
    )

    return stream


def main():
    """Main entry point"""
    logger.info("Initializing Voice AI Server...")

    try:
        server = VoiceAIServer()
        stream = create_voice_stream(server)

        # Mount FastRTC stream
        stream.mount(server.fastapp)

        # Start server
        logger.info("Starting server on %s:%d", server.config.HOST, server.config.PORT)

        uvicorn.run(
            server.fastapp,
            host=server.config.HOST,
            port=server.config.PORT,
            log_level="info"
        )

    except KeyboardInterrupt:
        logger.info("Server shutdown requested")
    except Exception as e:
        logger.error("Server error: %s", str(e))
        sys.exit(1)


if __name__ == "__main__":
    main()