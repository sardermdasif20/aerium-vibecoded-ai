"""Regression tests for local discovery."""
import asyncio
import unittest
from unittest.mock import patch

from services.intelligence import local_models
from services.intelligence.providers import Provider


class DiscoveryTests(unittest.TestCase):
    def test_only_local_servers_and_partial_success(self):
        providers = {
            "ollama": Provider("ollama", "Ollama", "ollama", "http://127.0.0.1:11434", ""),
            "llamacpp": Provider("llamacpp", "llama.cpp", "openai", "http://127.0.0.1:8089/v1", ""),
            "openai": Provider("openai", "OpenAI", "openai", "https://api.openai.com/v1", ""),
        }
        seen = []

        async def discover(provider):
            seen.append(provider.id)
            if provider.id == "ollama":
                raise TimeoutError
            return [{"id": "test-instruct"}]

        with patch("services.intelligence.providers", return_value=providers), patch(
            "services.intelligence.discover", side_effect=discover
        ):
            result = asyncio.run(local_models())
        self.assertCountEqual(seen, ["ollama", "llamacpp"])
        self.assertEqual(result["servers"], [
            {"provider": "ollama", "models": [], "available": False},
            {"provider": "llamacpp", "models": [{"id": "test-instruct"}], "available": True},
        ])
