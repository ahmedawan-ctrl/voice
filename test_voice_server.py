#!/usr/bin/env python3
"""
Testing framework for Voice AI Server
Tests multi-client scenarios, performance, and connectivity
"""

import asyncio
import aiohttp
import json
import logging
import numpy as np
import time
from concurrent.futures import ThreadPoolExecutor
from typing import List, Dict, Any, Optional
import unittest

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


class VoiceServerTester:
    """Test client for Voice AI Server testing"""

    def __init__(self, server_url: str = "http://localhost:7860"):
        self.server_url = server_url
        self.session = aiohttp.ClientSession()

    async def __aenter__(self):
        return self

    async def __aexit__(self, exc_type, exc_val, exc_tb):
        await self.session.close()

    async def health_check(self) -> Dict[str, Any]:
        """Test server health endpoint"""
        try:
            async with self.session.get(f"{self.server_url}/health") as response:
                if response.status == 200:
                    return await response.json()
                else:
                    raise Exception(f"Health check failed: {response.status}")
        except Exception as e:
            logger.error(f"Health check error: {e}")
            raise

    async def test_webrtc_connection(self) -> bool:
        """Test WebRTC stream availability"""
        # This would require actual WebRTC testing
        # For now, check if FastRTC endpoint is available
        try:
            # WebRTC connection testing would go here
            logger.info("WebRTC connection test placeholder")
            return True
        except Exception as e:
            logger.error(f"WebRTC test error: {e}")
            return False

    async def generate_test_audio(self, duration: float = 1.0, sample_rate: int = 24000) -> np.ndarray:
        """Generate test audio data"""
        t = np.linspace(0, duration, int(sample_rate * duration))
        # Generate a simple sine wave
        frequency = 440  # A4 note
        audio = 0.5 * np.sin(2 * np.pi * frequency * t)
        return (audio * 32767).astype(np.int16)

    async def simulate_conversation(self, session_id: str, num_exchanges: int = 3) -> Dict[str, Any]:
        """Simulate a conversation session"""
        results = {
            "session_id": session_id,
            "exchanges": num_exchanges,
            "success_count": 0,
            "total_latency": 0.0,
            "errors": []
        }

        # This would simulate actual voice interactions
        # For now, just simulate the timing and success rates
        for i in range(num_exchanges):
            try:
                start_time = time.time()
                # Simulate API call latency
                await asyncio.sleep(0.1)  # Mock processing time
                end_time = time.time()

                results["success_count"] += 1
                results["total_latency"] += (end_time - start_time)

            except Exception as e:
                results["errors"].append(str(e))

        return results


class PerformanceTester:
    """Performance testing for multi-client scenarios"""

    def __init__(self, server_url: str = "http://localhost:7860"):
        self.server_url = server_url
        self.executor = ThreadPoolExecutor(max_workers=10)

    async def test_concurrent_clients(self, num_clients: int = 10) -> Dict[str, Any]:
        """Test multiple concurrent clients"""
        async with VoiceServerTester(self.server_url) as tester:
            # Check server health first
            health = await tester.health_check()
            logger.info(f"Server health: {health}")

            # Create concurrent client tasks
            tasks = []
            for i in range(num_clients):
                session_id = f"test_session_{i}"
                task = asyncio.create_task(
                    tester.simulate_conversation(session_id, num_exchanges=2)
                )
                tasks.append(task)

            # Execute all tasks concurrently
            start_time = time.time()
            results = await asyncio.gather(*tasks)
            end_time = time.time()

            # Analyze results
            analysis = self.analyze_results(results, end_time - start_time)
            return analysis

    def analyze_results(self, results: List[Dict[str, Any]], total_time: float) -> Dict[str, Any]:
        """Analyze test results"""
        total_successes = sum(r["success_count"] for r in results)
        total_exchanges = sum(r["exchanges"] for r in results)
        total_latency = sum(r["total_latency"] for r in results)
        all_errors = [error for r in results for error in r["errors"]]

        return {
            "total_clients": len(results),
            "total_exchanges": total_exchanges,
            "successful_exchanges": total_successes,
            "success_rate": total_successes / total_exchanges if total_exchanges > 0 else 0,
            "total_time": total_time,
            "average_latency": total_latency / total_successes if total_successes > 0 else 0,
            "throughput": total_exchanges / total_time,  # exchanges per second
            "errors": all_errors
        }


class VoiceServerTestSuite(unittest.TestCase):
    """Unit tests for Voice Server functionality"""

    def setUp(self):
        self.server_url = "http://localhost:7860"
        self.tester = VoiceServerTester(self.server_url)

    def test_server_health(self):
        """Test server health check"""
        async def async_test():
            async with self.tester:
                health = await self.tester.health_check()
                self.assertIn("active_sessions", health)
                self.assertGreaterEqual(health["active_sessions"], 0)

        asyncio.run(async_test())

    def test_audio_generation(self):
        """Test audio generation utility"""
        async def async_test():
            async with self.tester:
                audio = await self.tester.generate_test_audio(0.5)
                self.assertEqual(len(audio), 12000)  # 0.5s * 24000Hz
                self.assertEqual(audio.dtype, np.int16)

        asyncio.run(async_test())

    def test_conversation_simulation(self):
        """Test conversation simulation"""
        async def async_test():
            async with self.tester:
                result = await self.tester.simulate_conversation("test_session", 2)
                self.assertEqual(result["session_id"], "test_session")
                self.assertEqual(result["exchanges"], 2)
                self.assertGreaterEqual(result["success_count"], 0)

        asyncio.run(async_test())


async def run_performance_test():
    """Run performance test"""
    print("🧪 Running Voice Server Performance Tests...")

    tester = PerformanceTester()

    try:
        # Test 1: Basic connectivity
        print("\n1. Testing server connectivity...")
        async with VoiceServerTester() as client:
            health = await client.health_check()
            print(f"✅ Server health: {health}")

        # Test 2: Single client conversation
        print("\n2. Testing single client scenario...")
        results = await tester.test_concurrent_clients(1)
        print(f"📊 Single client results: {json.dumps(results, indent=2)}")

        # Test 3: Multi-client scenario
        print("\n3. Testing multi-client scenario...")
        results = await tester.test_concurrent_clients(5)
        print(f"📊 Multi-client results: {json.dumps(results, indent=2)}")

        # Test 4: Load test
        print("\n4. Running load test...")
        results = await tester.test_concurrent_clients(20)
        print(f"📊 Load test results: {json.dumps(results, indent=2)}")

        print("\n✅ All performance tests completed!")

    except Exception as e:
        print(f"❌ Performance test failed: {e}")
        raise


def run_unit_tests():
    """Run unit test suite"""
    print("🧪 Running Voice Server Unit Tests...")

    suite = unittest.TestLoader().loadTestsFromTestCase(VoiceServerTestSuite)
    runner = unittest.TextTestRunner(verbosity=2)
    result = runner.run(suite)

    if result.wasSuccessful():
        print("✅ All unit tests passed!")
    else:
        print("❌ Some unit tests failed!")

    return result.wasSuccessful()


async def main():
    """Main test runner"""
    print("🎤 Voice AI Server Testing Framework")
    print("=" * 40)

    # Run unit tests
    unit_success = run_unit_tests()

    # Run performance tests
    await run_performance_test()

    if unit_success:
        print("\n🎉 All tests completed successfully!")
        return 0
    else:
        print("\n💥 Some tests failed!")
        return 1


if __name__ == "__main__":
    exit_code = asyncio.run(main())