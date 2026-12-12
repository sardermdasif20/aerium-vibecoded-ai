import tempfile
import time
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient

from firmware.host.bridge import Link, output_instruction, safe_base
from services.core.app import app
from services.core.device_listener import app as listener


WORKSPACE = {'X-Aerium-Request': 'workspace'}
HARDWARE = '/api/hardware'


class HardwareTests(unittest.TestCase):
    def setUp(self):
        data = tempfile.TemporaryDirectory()
        self.addCleanup(data.cleanup)
        env = patch.dict('os.environ', {'AERIUM_DATA_DIR': data.name})
        env.start()
        self.addCleanup(env.stop)
        self.client = TestClient(app, base_url='http://localhost', headers=WORKSPACE)
        self.addCleanup(self.client.close)

    def register(self, mode, board='esp32-s3'):
        result = self.client.post(f'{HARDWARE}/devices', json={'name': 'Bench', 'board': board, 'mode': mode})
        self.assertEqual(result.status_code, 201)
        dev = result.json()['device']
        return dev, result.json()['token']

    def send(self, dev, token, frame='boot-1', readings=None, **extra):
        packet = {'frame': frame, 'firmware': 's3-1.1', 'readings': readings if readings is not None else {'button': 0, 'indicator': 0}, **extra}
        return self.client.post(f'{HARDWARE}/link/{dev["id"]}/exchange', headers={'Authorization': 'Bearer ' + token}, json=packet)

    def device_path(self, dev):
        return f'{HARDWARE}/devices/{dev["id"]}'

    def command(self, dev, action, **opts):
        return self.client.post(self.device_path(dev) + '/commands', json={'action': action, 'approved': True, **opts})

    def test_registration_authentication_and_revocation(self):
        physical, token = self.register('physical')
        simulator, sim_token = self.register('simulation')
        self.assertIsNone(sim_token)
        self.assertTrue(token)
        self.assertNotIn(token, self.client.get(f'{HARDWARE}/devices').text)
        self.assertEqual(self.send(physical, 'wrong').status_code, 401)
        self.assertEqual(self.send(simulator, token).status_code, 401)
        self.assertEqual(self.client.post(self.device_path(physical) + '/simulate', json={}).status_code, 409)
        self.assertTrue(self.send(physical, token).json()['accepted'])
        self.assertFalse(self.send(physical, token).json()['accepted'])
        history = self.client.get(self.device_path(physical) + '/history').json()
        self.assertEqual(len(history), 1)
        devices = self.client.get(f'{HARDWARE}/devices').json()
        self.assertEqual({d['id']: d['online'] for d in devices}, {physical['id']: True, simulator['id']: False})
        self.client.delete(self.device_path(physical)).raise_for_status()
        self.assertEqual(self.send(physical, token).status_code, 401)

    def test_inputs_and_command_approval(self):
        physical, token = self.register('physical')
        for reading in ({}, {'unmapped': 1}, {'temperature': -100}, {'button': .5}, {'button': True}, {'indicator': '1'}):
            with self.subTest(reading=reading):
                self.assertEqual(self.send(physical, token, readings=reading).status_code, 422)
        self.assertEqual(self.command(physical, 'pulse').status_code, 409)
        self.send(physical, token, 'only-temperature', readings={'temperature': 26}).raise_for_status()
        self.assertEqual(self.command(physical, 'pulse').status_code, 409)
        self.send(physical, token, 'interlocked', readings={'indicator': 0, 'output_interlock': 1}).raise_for_status()
        self.assertEqual(self.command(physical, 'pulse').status_code, 409)
        self.send(physical, token, 'ready').raise_for_status()
        self.assertEqual(self.command(physical, 'pulse', approved=1).status_code, 422)
        self.assertEqual(self.command(physical, 'pulse', approved=False).status_code, 422)
        self.assertEqual(self.command(physical, 'pulse', duration_ms=1001).status_code, 422)
        response = self.client.post(self.device_path(physical) + '/commands', headers={'X-Aerium-Request': ''}, json={'action': 'pulse', 'approved': True})
        self.assertEqual(response.status_code, 403)
        self.assertEqual(self.command(physical, 'write_gpio').status_code, 422)

    def test_physical_handoff_acknowledgment_and_stop(self):
        physical, token = self.register('physical')
        self.send(physical, token).raise_for_status()
        pulse = self.command(physical, 'pulse', duration_ms=180).json()
        self.assertEqual(pulse['status'], 'queued')
        self.assertEqual(self.command(physical, 'pulse').status_code, 429)
        self.assertIsNone(self.send(physical, token).json()['command'])
        reply = self.send(physical, token, 'boot-2').json()
        self.assertEqual(reply['command'], {'id': pulse['id'], 'action': 'pulse', 'duration_ms': 180})
        self.assertEqual(output_instruction(reply), f'!P {pulse["id"]} 180')
        self.assertIsNone(self.send(physical, token, 'boot-3', ack=pulse['id']).json()['command'])
        log = self.client.get(self.device_path(physical) + '/logs').json()
        self.assertEqual(log[0]['note'], f'Device acknowledged command {pulse["id"]}')
        stop = self.command(physical, 'stop').json()
        self.assertTrue(stop['locked'])
        self.assertEqual(self.command(physical, 'pulse').status_code, 409)
        reply = self.send(physical, token, 'boot-4').json()
        self.assertEqual(output_instruction(reply), f'!S {stop["id"]}')
        self.assertEqual(output_instruction(self.send(physical, token, 'boot-5').json()), '!S 0')
        self.assertFalse(self.command(physical, 'unlock').json()['locked'])
        self.assertIsNone(output_instruction(self.send(physical, token, 'boot-6').json()))

    def test_pending_pulse_expires_without_dispatch(self):
        physical, token = self.register('physical')
        self.send(physical, token).raise_for_status()
        now = time.time()
        with patch('services.hardware.api.time.time', return_value=now):
            self.command(physical, 'pulse').raise_for_status()
        with patch('services.hardware.api.time.time', return_value=now + 4):
            self.assertIsNone(self.send(physical, token, 'boot-2').json()['command'])
        self.assertEqual(self.client.get(self.device_path(physical) + '/logs').json()[0]['note'], 'Indicator test expired before dispatch')

    def test_simulation_history_and_threshold_edges(self):
        dev, _ = self.register('simulation')
        path = self.device_path(dev)
        self.assertEqual(self.command(dev, 'pulse').status_code, 409)
        self.client.patch(path, json={'room': 'Greenhouse'}).raise_for_status()
        rule = {'metric': 'soil', 'direction': 'below', 'threshold': 25, 'label': 'Water soil'}
        self.client.post(path + '/rules', json=rule).raise_for_status()
        for soil in (20, 10, 30, 20):
            response = self.client.post(path + '/simulate', json={'soil': soil})
            self.assertEqual(response.json()['mode'], 'simulation')
        logs = self.client.get(path + '/logs').json()
        self.assertEqual(sum(log['note'].startswith('Rule · Water soil') for log in logs), 2)
        now = time.time()
        with patch('services.hardware.api.time.time', return_value=now):
            self.assertEqual(self.command(dev, 'pulse').json()['status'], 'applied to simulator')
            history = self.client.get(path + '/history?limit=1').json()
            self.assertEqual(history[0]['readings']['indicator'], 1)
        with patch('services.hardware.api.time.time', return_value=now + 1):
            later = self.client.get(path + '/history?after=' + str(history[0]['id'])).json()
            self.assertEqual(len(later), 1)
            self.assertEqual(later[0]['readings']['indicator'], 0)
            self.assertEqual(later[0]['readings']['soil'], 20)
            self.assertAlmostEqual(later[0]['t'], now + 0.25)
        self.assertTrue(self.command(dev, 'stop').json()['locked'])

    def test_telemetry_adapter_and_dedicated_tls_listener(self):
        dev, token = self.register('physical', 'adapter')
        route = f'{HARDWARE}/link/{dev["id"]}/exchange'
        frame = {'frame': 'a', 'readings': {'power': 8}}
        headers = {'Authorization': f'Bearer {token}'}
        with TestClient(listener, base_url='https://localhost') as remote:
            self.assertEqual(remote.get(f'{HARDWARE}/devices').status_code, 404)
            self.assertEqual(remote.post(route, json=frame).status_code, 401)
            self.assertEqual(remote.post(route, json=frame, headers={**headers, 'Origin': 'https://localhost'}).status_code, 401)
            self.assertEqual(remote.post(route, content=b'x' * 16385, headers=headers).status_code, 413)
            self.assertTrue(remote.post(route, json=frame, headers=headers).json()['accepted'])
        self.assertEqual(self.command(dev, 'pulse').status_code, 409)
        self.assertEqual(self.command(dev, 'stop').status_code, 409)

    def test_catalog_matches_reference_firmware(self):
        catalog = self.client.get(f'{HARDWARE}/catalog').json()
        self.assertEqual(catalog['boards']['esp32-s3']['logic'], 3.3)
        self.assertIn('output_interlock', catalog['metrics'])
        for board, filename in {'esp32-s3': 'main.cpp', 'uno': 'AeriumProbe.ino', 'pico': 'main.py'}.items():
            with self.subTest(board=board):
                reference = self.client.get(f'{HARDWARE}/firmware/{board}').json()
                self.assertEqual(reference['filename'], filename)
                self.assertIn('!P', reference['source'])


class BridgeTests(unittest.TestCase):
    def test_transport_boundaries_and_session_frames(self):
        for invalid in ('http://aerium.local', 'https://user@aerium.local', 'https://aerium.local?x=1', 'file:///tmp'):
            with self.subTest(invalid=invalid), self.assertRaises(ValueError):
                safe_base(invalid)
        self.assertEqual(safe_base('http://127.0.0.1:3000/'), 'http://127.0.0.1:3000')
        self.assertIsNone(output_instruction({'command': {'action': 'pulse', 'duration_ms': 1001}}))
        with patch('firmware.host.bridge.fetch') as fetch:
            link = Link('http://127.0.0.1:3000', 'a' * 16, 'token')
            for frame in ('2', '2', '1'):
                link.exchange({'frame': frame, 'readings': {'button': 0}})
            one, duplicate, restart = [call.args[2]['frame'] for call in fetch.call_args_list]
            self.assertEqual(one, duplicate)
            self.assertNotEqual(one.split('-')[0], restart.split('-')[0])


if __name__ == '__main__':
    unittest.main()
