"use client"

import { useState, useEffect, useRef, useCallback } from "react"
import { AudioUtils } from "@/lib/voice-agent-client"
import WebRTCVoiceClient from "@/lib/webrtc-voice-client"

export interface VoiceMessage {
  id: string;
  type: 'user' | 'agent' | 'system';
  content: string;
  timestamp: Date;
  audioData?: string;
}

export interface VoiceAgentState {
  isConnected: boolean;
  isConnecting: boolean;
  isProcessing: boolean;
  messages: VoiceMessage[];
  error: string | null;
}

export interface VoiceAgentOptions {
  serverUrl?: string;
  autoConnect?: boolean;
  enableAudioPlayback?: boolean;
}

const useVapi = (options: VoiceAgentOptions = {}) => {
  const [volumeLevel, setVolumeLevel] = useState(0)
  const [isSessionActive, setIsSessionActive] = useState(false)
  const [isMuted, setIsMuted] = useState(false)
  const [isConnected, setIsConnected] = useState(false)
  const [isProcessing, setIsProcessing] = useState(false)
  const [messages, setMessages] = useState<VoiceMessage[]>([])
  const [error, setError] = useState<string | null>(null)

  const clientRef = useRef<WebRTCVoiceClient | null>(null)
  const messageIdCounter = useRef(0)
  const volumeIntervalRef = useRef<NodeJS.Timeout | null>(null)

  const {
    serverUrl = 'ws://localhost:7860',
    autoConnect = true,
    enableAudioPlayback = true,
  } = options

  /**
   * Generate unique message ID
   */
  const generateMessageId = useCallback(() => {
    return `msg_${Date.now()}_${++messageIdCounter.current}`
  }, [])

  /**
   * Add message to conversation
   */
  const addMessage = useCallback((
    type: VoiceMessage['type'],
    content: string,
    audioData?: string
  ) => {
    const message: VoiceMessage = {
      id: generateMessageId(),
      type,
      content,
      timestamp: new Date(),
      audioData,
    }

    setMessages(prev => [...prev, message])
    return message
  }, [generateMessageId])

  /**
   * Connect to Voice Agent server
   */
  const connect = useCallback(async () => {
    if (clientRef.current?.isConnected()) {
      return
    }

    setError(null)

    try {
      const client = new WebRTCVoiceClient({ serverUrl })

      // Set up event handlers
      client.onOpen = () => {
        setIsConnected(true)
        setError(null)
        addMessage('system', '🤖 Voice Agent connected! You can now speak to me.')
      }

      client.onClose = () => {
        setIsConnected(false)
        setIsSessionActive(false)
        setVolumeLevel(0)
        addMessage('system', '❌ Connection lost. Trying to reconnect...')
      }

      client.onError = (error: Event) => {
        setIsConnected(false)
        setError('Connection failed')
        addMessage('system', '❌ Connection error occurred.')
      }

      client.onAudioResponse = async (audioData: ArrayBuffer, sampleRate: number) => {
        setIsProcessing(false)

        // Add message about audio response
        addMessage('agent', '🔊 Audio response received', audioData.toString())

        // Play audio if enabled
        if (enableAudioPlayback && audioData) {
          try {
            // Convert ArrayBuffer to playable format
            const audioContext = new AudioContext({ sampleRate })
            const audioBuffer = await audioContext.decodeAudioData(audioData.slice())
            const source = audioContext.createBufferSource()
            source.buffer = audioBuffer
            source.connect(audioContext.destination)
            source.start()

            // Clean up
            source.onended = () => audioContext.close()
          } catch (error) {
            console.error('Failed to play audio:', error)
          }
        }
      }

      client.onConnectionStateChange = (state: RTCPeerConnectionState) => {
        console.log('WebRTC state:', state)
        if (state === 'failed' || state === 'disconnected') {
          setIsConnected(false)
        }
      }

      clientRef.current = client
      await client.connect()

    } catch (error) {
      setIsConnected(false)
      setError(error instanceof Error ? error.message : 'Connection failed')
      addMessage('system', '❌ Failed to connect to Voice Agent.')
    }
  }, [serverUrl, addMessage, enableAudioPlayback])


  const toggleCall = useCallback(async () => {
    if (!isConnected) {
      await connect()
      return
    }

    if (!isSessionActive) {
      // Start microphone capture and WebRTC streaming
      setIsSessionActive(true)
      setIsMuted(false)
      try {
        await clientRef.current?.startMicrophoneCapture()
        // Start volume monitoring
        volumeIntervalRef.current = setInterval(() => {
          setVolumeLevel(Math.random() * 0.8 + 0.2)
        }, 100)
      } catch (error) {
        console.error('Failed to start microphone:', error)
        addMessage('system', '❌ Failed to access microphone.')
      }
    } else {
      // Toggle mute
      setIsMuted(!isMuted)
    }
  }, [isConnected, isSessionActive, isMuted, connect, addMessage])

  const toggleMute = useCallback(() => {
    if (isSessionActive) {
      setIsMuted(!isMuted)
    }
  }, [isSessionActive, isMuted])

  const endCall = useCallback(() => {
    if (isSessionActive) {
      // Stop microphone capture
      clientRef.current?.stopMicrophoneCapture()

      // Stop volume monitoring
      if (volumeIntervalRef.current) {
        clearInterval(volumeIntervalRef.current)
        volumeIntervalRef.current = null
      }

      setIsSessionActive(false)
      setVolumeLevel(0)
      setIsMuted(false)
    }
  }, [isSessionActive])

  /**
   * Send text message to Voice Agent
   */
  const sendText = useCallback((text: string) => {
    if (!clientRef.current?.isConnected()) {
      addMessage('system', '❌ Please wait for connection to be established.')
      return
    }

    // Add user message to conversation
    addMessage('user', text)

    // Send to server via control message (if needed)
    // Note: For now, text messages are handled through audio only
    console.log('Text message sent:', text)
    setIsProcessing(true)
  }, [addMessage])

  /**
   * Auto-connect on mount if enabled
   */
  useEffect(() => {
    if (autoConnect) {
      connect()
    }

    // Cleanup on unmount
    return () => {
      if (clientRef.current) {
        clientRef.current.disconnect()
      }
      if (volumeIntervalRef.current) {
        clearInterval(volumeIntervalRef.current)
      }
    }
  }, [autoConnect, connect])

  return {
    volumeLevel,
    isSessionActive,
    isMuted,
    isConnected,
    isProcessing,
    messages,
    error,
    toggleCall,
    toggleMute,
    endCall,
    sendText,
    isReady: isConnected && !isProcessing,
  }
}

export default useVapi
