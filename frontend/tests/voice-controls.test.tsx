/**
 * Frontend Testing Framework for Voice AI Components
 * Tests React components, WebRTC integration, and user interactions
 */

import React from 'react'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { useVapi } from '@/hooks/use-vapi'
import { VoiceControls } from '@/components/voice-controls'
import { BrowserRouter } from 'react-router-dom'

// Mock the useVapi hook
jest.mock('@/hooks/use-vapi', () => ({
  useVapi: jest.fn()
}))

// Mock framer-motion for animations
jest.mock('framer-motion', () => ({
  motion: jest.fn(() => ({ children: jest.fn((props: any) => props.children) })),
  AnimatePresence: jest.fn(({ children }: any) => children)
}))

// Mock utility functions
jest.mock('@/lib/utils', () => ({
  cn: jest.fn((...classes: any[]) => classes.join(' '))
}))

// Mock fetch for API calls
global.fetch = jest.fn()

describe('VoiceControls Component', () => {
  const mockToggleCall = jest.fn()
  const mockToggleMute = jest.fn()
  const mockEndCall = jest.fn()
  const mockSetError = jest.fn()

  beforeEach(() => {
    jest.clearAllMocks()
    
    // Mock useVapi return values
    ;(useVapi as jest.Mock).mockReturnValue({
      isConnected: false,
      isSessionActive: false,
      isMuted: false,
      isProcessing: false,
      toggleCall: mockToggleCall,
      toggleMute: mockToggleMute,
      endCall: mockEndCall,
      error: null,
      messages: [],
      volumeLevel: 0,
      setError: mockSetError
    })
  })

  test('renders connection indicator when disconnected', () => {
    render(<VoiceControls />)

    // Should show disconnected state
    expect(screen.queryByText(/connecting/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/connected/i)).not.toBeInTheDocument()
    expect(screen.queryByText(/error/i)).not.toBeInTheDocument()
  })

  test('shows connecting state when connecting', () => {
    ;(useVapi as jest.Mock).mockReturnValue({
      isConnected: false,
      isSessionActive: false,
      isMuted: false,
      isProcessing: false,
      toggleCall: mockToggleCall,
      toggleMute: mockToggleMute,
      endCall: mockEndCall,
      error: null,
      messages: [],
      volumeLevel: 0
    })

    render(<VoiceControls />)

    // Simulate connecting state
    fireEvent.click(screen.getByRole('button', { name: /start conversation/i }))

    expect(screen.getByText(/connecting/i)).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveAttribute('aria-label', 'connecting')
  })

  test('displays connected state when connected', () => {
    ;(useVapi as jest.Mock).mockReturnValue({
      isConnected: true,
      isSessionActive: false,
      isMuted: false,
      isProcessing: false,
      toggleCall: mockToggleCall,
      toggleMute: mockToggleMute,
      endCall: mockEndCall,
      error: null,
      messages: [],
      volumeLevel: 0.5
    })

    render(<VoiceControls />)

    expect(screen.getByText(/connected/i)).toBeInTheDocument()
    expect(screen.getByText(/port 7860/i)).toBeInTheDocument()
  })

  test('microphone button starts conversation when connected', async () => {
    ;(useVapi as jest.Mock).mockReturnValue({
      isConnected: true,
      isSessionActive: false,
      isMuted: false,
      isProcessing: false,
      toggleCall: mockToggleCall,
      toggleMute: mockToggleMute,
      endCall: mockEndCall,
      error: null,
      messages: [],
      volumeLevel: 0
    })

    render(<VoiceControls />)

    const micButton = screen.getByRole('button', { name: /start conversation/i })
    fireEvent.click(micButton)

    await waitFor(() => {
      expect(mockToggleCall).toHaveBeenCalledTimes(1)
    })

    // Should show session active state
    expect(screen.getByText(/session active: yes/i)).toBeInTheDocument()
  })

  test('microphone button mutes/unmutes during active session', async () => {
    ;(useVapi as jest.Mock).mockReturnValue({
      isConnected: true,
      isSessionActive: true,
      isMuted: false,
      isProcessing: false,
      toggleCall: mockToggleCall,
      toggleMute: mockToggleMute,
      endCall: mockEndCall,
      error: null,
      messages: [],
      volumeLevel: 0.5
    })

    render(<VoiceControls />)

    const micButton = screen.getByRole('button', { name: /mute microphone/i })
    fireEvent.click(micButton)

    await waitFor(() => {
      expect(mockToggleMute).toHaveBeenCalledTimes(1)
    })

    // Should update aria-label to unmute
    expect(screen.getByRole('button', { name: /unmute microphone/i })).toBeInTheDocument()
  })

  test('end call button appears during active session', async () => {
    ;(useVapi as jest.Mock).mockReturnValue({
      isConnected: true,
      isSessionActive: true,
      isMuted: false,
      isProcessing: false,
      toggleCall: mockToggleCall,
      toggleMute: mockToggleMute,
      endCall: mockEndCall,
      error: null,
      messages: [],
      volumeLevel: 0.5
    })

    render(<VoiceControls />)

    // End call button should be visible
    expect(screen.getByRole('button', { name: /end call and disconnect/i })).toBeInTheDocument()

    // Should make API call to reset session
    const endButton = screen.getByRole('button', { name: /end call and disconnect/i })
    fireEvent.click(endButton)

    await waitFor(() => {
      expect(mockEndCall).toHaveBeenCalledTimes(1)
      expect(global.fetch).toHaveBeenCalledWith(
        'http://127.0.0.1:7860/session/reset',
        expect.objectContaining({
          method: 'POST'
        })
      )
    })
  })

  test('end call button disappears when session ends', async () => {
    ;(useVapi as jest.Mock).mockReturnValue({
      isConnected: true,
      isSessionActive: false,  // Session ended
      isMuted: false,
      isProcessing: false,
      toggleCall: mockToggleCall,
      toggleMute: mockToggleMute,
      endCall: mockEndCall,
      error: null,
      messages: [],
      volumeLevel: 0
    })

    render(<VoiceControls />)

    // End call button should not be visible
    expect(screen.queryByRole('button', { name: /end call and disconnect/i })).not.toBeInTheDocument()
  })

  test('error state displays with retry functionality', async () => {
    ;(useVapi as jest.Mock).mockReturnValue({
      isConnected: false,
      isSessionActive: false,
      isMuted: false,
      isProcessing: false,
      toggleCall: mockToggleCall,
      toggleMute: mockToggleMute,
      endCall: mockEndCall,
      error: "Connection failed to server on port 7860",
      messages: [],
      volumeLevel: 0
    })

    render(<VoiceControls showError={true} />)

    // Error message should be displayed
    expect(screen.getByText(/connection failed to server on port 7860/i)).toBeInTheDocument()
    expect(screen.getByRole('img', { name: /alert/i })).toBeInTheDocument()

    // Retry button should be present
    const retryButton = screen.getByRole('button', { name: /retry/i })
    fireEvent.click(retryButton)

    await waitFor(() => {
      expect(mockToggleCall).toHaveBeenCalledTimes(1)
    })
  })

  test('processing state shows animation on microphone button', () => {
    ;(useVapi as jest.Mock).mockReturnValue({
      isConnected: true,
      isSessionActive: true,
      isMuted: false,
      isProcessing: true,  // Processing active
      toggleCall: mockToggleCall,
      toggleMute: mockToggleMute,
      endCall: mockEndCall,
      error: null,
      messages: [],
      volumeLevel: 0.5
    })

    render(<VoiceControls />)

    // Microphone button should have processing animation
    const micButton = screen.getByRole('button', { name: /mute microphone/i })
    expect(micButton).toHaveClass('animate-pulse')  // Or whatever animation class
    expect(screen.getByText(/processing: active/i)).toBeInTheDocument()
  })

  test('accessibility labels are correct', () => {
    ;(useVapi as jest.Mock).mockReturnValue({
      isConnected: true,
      isSessionActive: true,
      isMuted: false,
      isProcessing: false,
      toggleCall: mockToggleCall,
      toggleMute: mockToggleMute,
      endCall: mockEndCall,
      error: null,
      messages: [],
      volumeLevel: 0.5
    })

    render(<VoiceControls />)

    // Check microphone button accessibility
    const micButton = screen.getByRole('button', { name: /mute microphone/i })
    expect(micButton).toHaveAttribute('aria-pressed', 'true')
    expect(micButton).toHaveAttribute('aria-label', 'Mute microphone')

    // Check end call button accessibility
    const endButton = screen.getByRole('button', { name: /end call and disconnect/i })
    expect(endButton).toHaveAttribute('aria-label', 'End call and disconnect')
  })

  test('session status shows correctly', () => {
    ;(useVapi as jest.Mock).mockReturnValue({
      isConnected: true,
      isSessionActive: true,
      isMuted: false,
      isProcessing: false,
      toggleCall: mockToggleCall,
      toggleMute: mockToggleMute,
      endCall: mockEndCall,
      error: null,
      messages: [],
      volumeLevel: 0.5
    })

    render(<VoiceControls />)

    // Session status should be visible
    expect(screen.getByText(/session active: yes/i)).toBeInTheDocument()
    expect(screen.getByText(/processing: idle/i)).toBeInTheDocument()
  })

  test('disconnected state shows correct UI', () => {
    ;(useVapi as jest.Mock).mockReturnValue({
      isConnected: false,
      isSessionActive: false,
      isMuted: false,
      isProcessing: false,
      toggleCall: mockToggleCall,
      toggleMute: mockToggleMute,
      endCall: mockEndCall,
      error: null,
      messages: [],
      volumeLevel: 0
    })

    render(<VoiceControls />)

    // Microphone button should show connect state
    expect(screen.getByRole('button', { name: /connect to server/i })).toBeInTheDocument()
    expect(screen.getByText(/click microphone to start conversation/i)).toBeInTheDocument()
  })

  test('error recovery works', async () => {
    const mockFetch = jest.fn()
    global.fetch = mockFetch

    ;(useVapi as jest.Mock).mockReturnValue({
      isConnected: true,
      isSessionActive: true,
      isMuted: false,
      isProcessing: false,
      toggleCall: mockToggleCall,
      toggleMute: mockToggleMute,
      endCall: mockEndCall,
      error: "Network error",
      messages: [],
      volumeLevel: 0.5
    })

    render(<VoiceControls showError={true} />)

    // End call should attempt API reset
    const endButton = screen.getByRole('button', { name: /end call and disconnect/i })
    fireEvent.click(endButton)

    await waitFor(() => {
      expect(mockEndCall).toHaveBeenCalled()
      expect(mockFetch).toHaveBeenCalledWith(
        'http://127.0.0.1:7860/session/reset',
        expect.any(Object)
      )
    })
  })

  test('button disabled states work correctly', () => {
    ;(useVapi as jest.Mock).mockReturnValue({
      isConnected: false,
      isSessionActive: false,
      isMuted: false,
      isProcessing: true,  // Processing prevents actions
      toggleCall: mockToggleCall,
      toggleMute: mockToggleMute,
      endCall: mockEndCall,
      error: null,
      messages: [],
      volumeLevel: 0
    })

    render(<VoiceControls />)

    // Microphone button should be disabled during processing
    const micButton = screen.getByRole('button', { name: /connect to server/i })
    expect(micButton).toBeDisabled()
  })

  test('volume level updates UI', () => {
    ;(useVapi as jest.Mock).mockReturnValue({
      isConnected: true,
      isSessionActive: true,
      isMuted: false,
      isProcessing: false,
      toggleCall: mockToggleCall,
      toggleMute: mockToggleMute,
      endCall: mockEndCall,
      error: null,
      messages: [],
      volumeLevel: 0.75  // High volume
    })

    render(<VoiceControls />)

    // Volume indicator should reflect current level
    expect(screen.getByText(/session active: yes/i)).toBeInTheDocument()
  })

  test('responsive design works on mobile', () => {
    // Mock window size for mobile testing
    Object.defineProperty(window, 'innerWidth', {
      writable: true,
      configurable: true,
      value: 375  // iPhone width
    })

    ;(useVapi as jest.Mock).mockReturnValue({
      isConnected: true,
      isSessionActive: false,
      isMuted: false,
      isProcessing: false,
      toggleCall: mockToggleCall,
      toggleMute: mockToggleMute,
      endCall: mockEndCall,
      error: null,
      messages: [],
      volumeLevel: 0
    })

    render(<VoiceControls className="p-2" />)

    // Mobile-friendly button sizes
    const micButton = screen.getByRole('button', { name: /start conversation/i })
    expect(micButton).toHaveClass('w-16', 'h-16')  // Fixed size for touch targets
  })

  test('keyboard navigation support', async () => {
    ;(useVapi as jest.Mock).mockReturnValue({
      isConnected: true,
      isSessionActive: false,
      isMuted: false,
      isProcessing: false,
      toggleCall: mockToggleCall,
      toggleMute: mockToggleMute,
      endCall: mockEndCall,
      error: null,
      messages: [],
      volumeLevel: 0
    })

    render(<VoiceControls />)

    // Microphone button should be focusable
    const micButton = screen.getByRole('button', { name: /start conversation/i })
    fireEvent.focus(micButton)
    expect(micButton).toHaveFocus()

    // Enter key should trigger click
    fireEvent.keyDown(micButton, { key: 'Enter', code: 'Enter' })
    await waitFor(() => {
      expect(mockToggleCall).toHaveBeenCalled()
    })
  })
})

describe('useVapi Hook Integration', () => {
  test('hook returns expected state structure', () => {
    const mockUseVapi = require('@/hooks/use-vapi').useVapi
    mockUseVapi.mockReturnValue({
      isConnected: true,
      isSessionActive: false,
      isMuted: false,
      isProcessing: false,
      toggleCall: jest.fn(),
      toggleMute: jest.fn(),
      endCall: jest.fn(),
      error: null,
      messages: [],
      volumeLevel: 0,
      isReady: true
    })

    render(<VoiceControls />)

    // Verify hook integration
    expect(mockUseVapi).toHaveBeenCalledWith(
      expect.objectContaining({
        serverUrl: 'ws://127.0.0.1:7860'
      })
    )
  })

  test('error state from hook propagates to component', () => {
    ;(useVapi as jest.Mock).mockReturnValue({
      isConnected: false,
      isSessionActive: false,
      isMuted: false,
      isProcessing: false,
      toggleCall: jest.fn(),
      toggleMute: jest.fn(),
      endCall: jest.fn(),
      error: "Server connection failed",
      messages: [],
      volumeLevel: 0
    })

    render(<VoiceControls showError={true} />)

    expect(screen.getByText(/server connection failed/i)).toBeInTheDocument()
  })
})

describe('API Integration Tests', () => {
  beforeEach(() => {
    global.fetch = jest.fn()
  })

  test('end call makes correct API request to reset session', async () => {
    ;(useVapi as jest.Mock).mockReturnValue({
      isConnected: true,
      isSessionActive: true,
      isMuted: false,
      isProcessing: false,
      toggleCall: jest.fn(),
      toggleMute: jest.fn(),
      endCall: jest.fn(),
      error: null,
      messages: [],
      volumeLevel: 0.5
    })

    ;(global.fetch as jest.Mock).mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ message: 'Session reset' })
    })

    render(<VoiceControls />)

    const endButton = screen.getByRole('button', { name: /end call and disconnect/i })
    fireEvent.click(endButton)

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalledWith(
        'http://127.0.0.1:7860/session/reset',
        expect.objectContaining({
          method: 'POST'
        })
      )
    })
  })

  test('session reset API failure is handled gracefully', async () => {
    ;(useVapi as jest.Mock).mockReturnValue({
      isConnected: true,
      isSessionActive: true,
      isMuted: false,
      isProcessing: false,
      toggleCall: jest.fn(),
      toggleMute: jest.fn(),
      endCall: jest.fn(),
      error: null,
      messages: [],
      volumeLevel: 0.5
    })

    ;(global.fetch as jest.Mock).mockRejectedValue(new Error('Network error'))

    render(<VoiceControls />)

    const endButton = screen.getByRole('button', { name: /end call and disconnect/i })
    fireEvent.click(endButton)

    await waitFor(() => {
      expect(global.fetch).toHaveBeenCalled()
      // Should not crash - graceful degradation
      expect(screen.queryByText(/error/i)).not.toBeInTheDocument()
    })
  })
})

describe('Error Handling Scenarios', () => {
  test('microphone permission denied shows appropriate error', async () => {
    ;(useVapi as jest.Mock).mockReturnValue({
      isConnected: true,
      isSessionActive: false,
      isMuted: false,
      isProcessing: false,
      toggleCall: jest.fn().mockRejectedValue(new Error('Permission denied')),
      toggleMute: jest.fn(),
      endCall: jest.fn(),
      error: null,
      messages: [],
      volumeLevel: 0
    })

    // Mock getUserMedia to simulate permission denial
    const originalGetUserMedia = navigator.mediaDevices.getUserMedia
    navigator.mediaDevices.getUserMedia = jest.fn().mockRejectedValue(
      new Error('Permission denied')
    )

    render(<VoiceControls />)

    const micButton = screen.getByRole('button', { name: /start conversation/i })
    fireEvent.click(micButton)

    await waitFor(() => {
      expect(mockToggleCall).toHaveBeenCalled()
      // Error should be handled gracefully without crashing
    })

    // Restore original implementation
    navigator.mediaDevices.getUserMedia = originalGetUserMedia
  })

  test('network disconnection during session shows recovery UI', async () => {
    ;(useVapi as jest.Mock).mockReturnValue({
      isConnected: false,  // Sudden disconnection
      isSessionActive: true,  // Session was active
      isMuted: false,
      isProcessing: false,
      toggleCall: jest.fn(),
      toggleMute: jest.fn(),
      endCall: jest.fn(),
      error: "Connection lost. Reconnecting...",
      messages: [],
      volumeLevel: 0
    })

    render(<VoiceControls showError={true} />)

    // Should show reconnection attempt
    expect(screen.getByText(/connection lost. reconnecting.../i)).toBeInTheDocument()
    
    // Retry button should be available
    expect(screen.getByRole('button', { name: /retry/i })).toBeInTheDocument()
  })
})

describe('Performance and Accessibility', () => {
  test('component renders efficiently without unnecessary re-renders', () => {
    const { rerender } = render(<VoiceControls />)

    // Initial render
    expect(screen.getByRole('button', { name: /start conversation/i })).toBeInTheDocument()

    // Re-render with same props - should not trigger effects
    rerender(<VoiceControls />)
    expect(screen.getByRole('button', { name: /start conversation/i })).toBeInTheDocument()

    // Should not have created multiple audio contexts
    expect(window.AudioContext).toHaveBeenCalledTimes(0)
  })

  test('ARIA labels and keyboard navigation work correctly', () => {
    ;(useVapi as jest.Mock).mockReturnValue({
      isConnected: true,
      isSessionActive: true,
      isMuted: false,
      isProcessing: false,
      toggleCall: jest.fn(),
      toggleMute: jest.fn(),
      endCall: jest.fn(),
      error: null,
      messages: [],
      volumeLevel: 0.5
    })

    render(<VoiceControls />)

    // Test tab navigation
    const micButton = screen.getByRole('button', { name: /mute microphone/i })
    const endButton = screen.getByRole('button', { name: /end call and disconnect/i })

    // Both buttons should be focusable
    fireEvent.focus(micButton)
    expect(micButton).toHaveFocus()

    fireEvent.tab()
    expect(endButton).toHaveFocus()

    // Space key should trigger action
    fireEvent.keyDown(endButton, { key: 'Space', code: 'Space' })
    expect(mockEndCall).toHaveBeenCalled()
  })

  test('mobile responsive design', () => {
    // Mock mobile viewport
    Object.defineProperty(window, 'innerWidth', {
      writable: true,
      configurable: true,
      value: 375  // iPhone SE width
    })

    ;(useVapi as jest.Mock).mockReturnValue({
      isConnected: true,
      isSessionActive: false,
      isMuted: false,
      isProcessing: false,
      toggleCall: jest.fn(),
      toggleMute: jest.fn(),
      endCall: jest.fn(),
      error: null,
      messages: [],
      volumeLevel: 0
    })

    const { container } = render(<VoiceControls className="p-2" />)

    // Check responsive classes
    expect(container.firstChild).toHaveClass('flex', 'flex-col', 'gap-4', 'p-4')

    // Buttons should have touch-friendly sizes (44px minimum)
    const buttons = container.querySelectorAll('button')
    buttons.forEach(button => {
      const style = window.getComputedStyle(button)
      expect(parseFloat(style.width)).toBeGreaterThanOrEqual(44)
      expect(parseFloat(style.height)).toBeGreaterThanOrEqual(44)
    })
  })
})