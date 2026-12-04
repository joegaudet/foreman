import json
import unittest
from pathlib import Path

from foreman_fastapi.vault import MemoryVaultStore, Vault, VaultError

NODE = json.loads((Path(__file__).parent / "fixtures" / "vault.json").read_text())
KEY = bytes([7]) * 32


class VaultTest(unittest.TestCase):
    def test_opens_a_secret_that_the_node_vault_sealed(self):
        store = MemoryVaultStore()
        store.set(NODE["name"], NODE["sealed"])
        self.assertEqual(NODE["secret"], Vault(key=KEY, store=store).reveal(NODE["name"]))

    def test_a_secret_does_not_open_under_another_name_or_key(self):
        store = MemoryVaultStore()
        store.set("other", NODE["sealed"])
        with self.assertRaises(VaultError):
            Vault(key=KEY, store=store).reveal("other")
        store.set(NODE["name"], NODE["sealed"])
        with self.assertRaises(VaultError):
            Vault(key=bytes(32), store=store).reveal(NODE["name"])

    def test_put_reveal_delete_and_the_format(self):
        vault = Vault(key=KEY)
        vault.put("openai", "sk-1")
        sealed = json.loads(vault.store.get("openai"))
        self.assertEqual({"v", "alg", "key", "iv", "tag", "data"}, set(sealed))
        self.assertEqual((1, "A256GCM"), (sealed["v"], sealed["alg"]))
        self.assertNotIn("sk-1", vault.store.get("openai"))
        self.assertEqual("sk-1", vault.reveal("openai"))
        self.assertIsNone(vault.reveal("nope"))
        self.assertTrue(vault.delete("openai"))
        self.assertIsNone(vault.reveal("openai"))

    def test_resolve_takes_vault_and_env_references(self):
        vault = Vault(key=KEY, env={"KEY": "from-env"})
        vault.put("a", "from-vault")
        self.assertEqual(("from-vault", "from-env", None), (vault.resolve("vault:a"), vault.resolve("env:KEY"), vault.resolve("env:NO")))
        with self.assertRaises(VaultError):
            vault.resolve("file:x")

    def test_a_kms_hook_wraps_the_data_key(self):
        class Kms:
            def wrap(self, data_key):
                return data_key.hex()

            def unwrap(self, wrapped):
                return bytes.fromhex(wrapped)

        vault = Vault(kms=Kms())
        vault.put("a", "b")
        self.assertEqual("b", vault.reveal("a"))

    def test_the_key_must_have_32_bytes(self):
        with self.assertRaises(VaultError):
            Vault(key=b"short")
        with self.assertRaises(VaultError):
            Vault()
