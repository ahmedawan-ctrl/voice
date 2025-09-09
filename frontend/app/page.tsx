import { Hero } from "@/components/hero"
import { VoiceControls } from "@/components/voice-controls"

export default function Home() {
  return (
    <>
      <Hero />
      <div className="flex justify-center mt-8">
        <VoiceControls />
      </div>
    </>
  )
}
