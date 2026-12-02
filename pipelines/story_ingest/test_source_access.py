import json
from pathlib import Path
import subprocess
import tempfile
import unittest
from unittest.mock import Mock,patch
from runner import Pipeline,SourceAccessRequired,SourceChallenged,SourceRateLimited

class SourceAccessTests(unittest.TestCase):
    def source(self,receipt):
        with tempfile.TemporaryDirectory() as tmp:
            pipe=object.__new__(Pipeline);pipe.root=Path(tmp);pipe.config_path=Path(tmp)/'config.json'
            result=subprocess.CompletedProcess([],1,stdout=json.dumps(receipt))
            with patch('runner.subprocess.run',return_value=result):return pipe.source('catalog')
    def test_access_gate_is_distinct_from_transient_failure(self):
        with self.assertRaises(SourceAccessRequired):self.source({'code':'SOURCE_ACCESS_REQUIRED','message':'Sign in normally'})
        with self.assertRaises(RuntimeError) as caught:self.source({'code':'SOURCE_ERROR','message':'HTTP503'})
        self.assertNotIsInstance(caught.exception,SourceAccessRequired)
    def test_human_verification_is_its_own_terminal_condition(self):
        with self.assertRaises(SourceChallenged) as caught:self.source({'code':'SOURCE_CHALLENGE','message':'Human check'})
        self.assertNotIsInstance(caught.exception,SourceAccessRequired)
    def test_rate_limit_preserves_server_retry_after(self):
        with self.assertRaises(SourceRateLimited) as caught:self.source({'code':'SOURCE_RATE_LIMITED','message':'Wait','retry_after_seconds':300})
        self.assertEqual(caught.exception.retry_after,300)
