/**
 * Voice Controls Component
 * Handles microphone button, end call functionality, and error states
 * Integrates with useVapi hook for backend communication
 */

"use client"

import React from "react"
import { Mic, MicOff, PhoneOff, AlertCircle } from "lucide-react"
import { Button } from "@/components/ui/button"
import useVapi from "@/hooks/use-vapi"
import { motion, AnimatePresence } from "framer-motion"
import { cn } from "@/lib/utils"

interface VoiceControlsProps {
  className?: string
  showError?: boolean
  errorMessage?: string
}

export const VoiceControls: React.FC<VoiceControlsProps> = ({
  className,
  showError = false,
  errorMessage = "Connection error. Please try again."
}) => {
  const {
    isConnected,
    isSessionActive,
    isMuted,
    isProcessing,
    toggleCall,
    toggleMute,
    endCall,
    error
  } = useVapi({
    serverUrl: 'ws://127.0.0.1:7860', // Backend server port
    autoConnect: true,
    enableAudioPlayback: true
  })

  // Connection state management
  const isConnecting = !isConnected && !error
  const hasConnectionError = error && !isConnected

  // Button click handlers with error handling
  const handleToggleCall = async () => {
    try {
      if (!isConnected) {
        console.log('Establishing connection to voice server on port 7860...')
      }
      await toggleCall()
    } catch (error) {
      console.error('Failed to toggle call:', error)
      // Show error state - this would trigger showError prop
    }
  }

  const handleToggleMute = () => {
    if (isSessionActive) {
      toggleMute()
    }
  }

  const handleEndCall = async () => {
    try {
      console.log('Ending call and terminating session...')
      endCall()
      
      // Notify backend of session termination
      try {
        const response = await fetch(`http://127.0.0.1:7860/session/reset`, {
          method: 'POST'
        })
        if (response.ok) {
          console.log('Session terminated successfully')
        }
      } catch (netError) {
        console.warn('Session reset notification failed:', netError)
        // Non-critical - session will timeout naturally
      }
    } catch (error) {
      console.error('Failed to end call:', error)
    }
  }

  // Connection status indicator
  const getConnectionStatus = () => {
    if (hasConnectionError) return 'error'
    if (isConnecting) return 'connecting'
    if (isConnected) return 'connected'
    return 'disconnected'
  }

  const connectionStatus = getConnectionStatus()

  return (
    <div className={cn("flex flex-col items-center gap-4 p-4", className)}>
      {/* Connection Status Indicator */}
      <AnimatePresence mode="wait">
        {connectionStatus === 'connecting' && (
          <motion.div
            key="connecting"
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.8 }}
            className="flex items-center gap-2 text-yellow-400"
          >
            <div className="w-4 h-4 border-2 border-yellow-400 border-t-transparent rounded-full animate-spin" />
            <span className="text-sm font-medium">Connecting to voice server...</span>
          </motion.div>
        )}
        
        {connectionStatus === 'connected' && (
          <motion.div
            key="connected"
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            className="flex items-center gap-2 text-green-400"
          >
            <div className="w-3 h-3 bg-green-400 rounded-full animate-pulse" />
            <span className="text-sm font-medium">Connected (Port 7860)</span>
          </motion.div>
        )}

        {connectionStatus === 'error' && (
          <motion.div
            key="error"
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            className="flex items-center gap-2 text-red-400"
          >
            <AlertCircle className="w-4 h-4" />
            <span className="text-sm font-medium">{errorMessage}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Control Buttons */}
      <div className="flex items-center gap-4">
        {/* Microphone Button */}
        <motion.div
          animate={{ 
            scale: isProcessing ? 1.05 : 1,
            rotate: isProcessing ? 5 : 0 
          }}
          transition={{ duration: 0.1 }}
        >
          <Button
            variant={isConnected ? "default" : "secondary"}
            size="lg"
            onClick={handleToggleCall}
            disabled={!isConnected || isProcessing}
            className={cn(
              "w-16 h-16 rounded-full p-0 shadow-lg",
              isSessionActive && !isMuted && "bg-green-500 hover:bg-green-600",
              isSessionActive && isMuted && "bg-orange-500 hover:bg-orange-600",
              !isSessionActive && isConnected && "bg-blue-500 hover:bg-blue-600",
              !isConnected && "bg-gray-500 cursor-not-allowed"
            )}
            aria-label={
              isSessionActive 
                ? isMuted 
                  ? "Unmute microphone" 
                  : "Mute microphone"
                : isConnected 
                  ? "Start conversation"
                  : "Connect to server"
            }
            aria-pressed={isSessionActive}
          >
            {isSessionActive ? (
              isMuted ? (
                <MicOff className="w-6 h-6" />
              ) : (
                <Mic className="w-6 h-6" />
              )
            ) : (
              <Mic className="w-6 h-6" />
            )}
          </Button>
        </motion.div>

        {/* End Call Button - Only visible during active session */}
        <AnimatePresence>
          {isSessionActive && (
            <motion.div
              initial={{ opacity: 0, scale: 0.8 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.8 }}
              className="flex items-center"
            >
              <Button
                variant="destructive"
                size="lg"
                onClick={handleEndCall}
                className="w-16 h-16 rounded-full p-0 shadow-lg bg-red-500 hover:bg-red-600"
                aria-label="End call and disconnect"
              >
                <PhoneOff className="w-6 h-6" />
              </Button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Session Status and Latency Indicator */}
      {isConnected && (
        <div className="flex items-center gap-4 text-xs text-gray-400">
          <span>Session Active: {isSessionActive ? 'Yes' : 'No'}</span>
          {isSessionActive && (
            <span className="flex items-center gap-1">
              <div className="w-2 h-2 bg-green-400 rounded-full animate-pulse" />
              Processing: {isProcessing ? 'Active' : 'Idle'}
            </span>
          )}
        </div>
      )}

      {/* Error Display */}
      <AnimatePresence>
        {showError && error && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            className="flex items-center gap-2 text-red-400 text-sm mt-2"
          >
            <AlertCircle className="w-4 h-4" />
            {error}
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                // Trigger reconnection
                toggleCall()
              }}
              className="ml-2 text-red-400 hover:text-red-300"
            >
              Retry
            </Button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Accessibility Instructions */}
      <div className="text-xs text-gray-500 mt-4 text-center max-w-xs">
        <p>Click microphone to start conversation</p>
        <p>Toggle to mute during call</p>
        <p>End call button appears when active</p>
      </div>
    </div>
  )
}

VoiceControls.displayName = "VoiceControls"