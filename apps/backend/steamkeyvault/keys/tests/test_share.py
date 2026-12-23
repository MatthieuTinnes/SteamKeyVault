from datetime import timedelta
from importlib import import_module

from django.apps import apps
from django.contrib.auth import get_user_model
from django.test import Client, TestCase
from django.utils import timezone

from steamkeyvault.games.models import UserGame
from steamkeyvault.keys.helpers import purge_finished_shares
from steamkeyvault.keys.models import Key, ShareKeyToken

User = get_user_model()

ENVELOPE = 'v1.AAECAwQFBgcICQoL.c2hhcmVkLWtleS1jaXBoZXJ0ZXh0'
OTHER_ENVELOPE = 'v1.CwoJCAcGBQQDAgEA.b3RoZXItY2lwaGVydGV4dA=='
PLAIN_KEY = 'ABCDE-FGHIJ-KLMNO'


class ShareTestCase(TestCase):
    def setUp(self):
        self.client = Client()
        self.user = User.objects.create_user(username='donor', email='donor@x.com', password='Pass123!@abc')
        self.game = UserGame.objects.create(user=self.user, name='Custom game')
        self.key = Key.objects.create(key=ENVELOPE, userGame=self.game)

    def create_share(self, token='tok', **kwargs):
        fields = {'shared_key': ENVELOPE, 'expires_at': timezone.now() + timedelta(days=1), **kwargs}
        return ShareKeyToken.objects.create(key=self.key, token=token, **fields)


class ShareAPITest(ShareTestCase):
    def post_create(self, value):
        self.client.force_login(self.user)
        return self.client.post(
            f'/api/keys/share/{self.key.id}/create', data={'key': value}, content_type='application/json',
        )

    def post_reveal(self, token='tok'):
        return self.client.post(
            f'/api/keys/share/{token}/reveal', data={'turnstile_token': 'x'}, content_type='application/json',
        )

    def test_create_stores_the_envelope(self):
        resp = self.post_create(ENVELOPE)
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(ShareKeyToken.objects.get().shared_key, ENVELOPE)

    def test_create_rejects_unencrypted_keys(self):
        for value in (PLAIN_KEY, f'v1.{PLAIN_KEY}', f'v1.{PLAIN_KEY}.x', f'{ENVELOPE}\n{PLAIN_KEY}'):
            with self.subTest(value=value):
                self.assertEqual(self.post_create(value).status_code, 400)
        self.assertFalse(ShareKeyToken.objects.exists())

    def test_create_again_keeps_the_token(self):
        first = self.post_create(ENVELOPE).json()
        second = self.post_create(OTHER_ENVELOPE).json()
        self.assertEqual(first['share_url'], second['share_url'])
        self.assertEqual(ShareKeyToken.objects.get().shared_key, OTHER_ENVELOPE)

    def test_info_tells_whether_the_key_is_encrypted(self):
        self.create_share('new')
        self.create_share('old', shared_key=PLAIN_KEY)
        self.assertTrue(self.client.get('/api/keys/share/new').json()['encrypted'])
        self.assertFalse(self.client.get('/api/keys/share/old').json()['encrypted'])

    def test_reveal_returns_the_envelope_once_and_clears_it(self):
        share = self.create_share()
        resp = self.post_reveal()
        self.assertEqual(resp.status_code, 200)
        self.assertEqual(resp.json()['key'], ENVELOPE)

        share.refresh_from_db()
        self.key.refresh_from_db()
        self.assertEqual(share.shared_key, '')
        self.assertTrue(self.key.used)
        self.assertEqual(self.post_reveal().status_code, 410)

    def test_reveal_still_works_for_links_created_unencrypted(self):
        self.create_share(shared_key=PLAIN_KEY)
        self.assertEqual(self.post_reveal().json()['key'], PLAIN_KEY)


class PurgeFinishedSharesTest(ShareTestCase):
    def setUp(self):
        super().setUp()
        now = timezone.now()
        self.create_share('active')
        self.create_share('revealed', shared_key=PLAIN_KEY, revealed_at=now)
        self.create_share('expired', shared_key=PLAIN_KEY, expires_at=now - timedelta(minutes=1))

    def assert_only_active_is_kept(self):
        self.assertEqual(
            dict(ShareKeyToken.objects.values_list('token', 'shared_key')),
            {'active': ENVELOPE, 'revealed': '', 'expired': ''},
        )

    def test_helper(self):
        self.assertEqual(purge_finished_shares(), 2)
        self.assert_only_active_is_kept()
        self.assertEqual(purge_finished_shares(), 0)

    def test_migration(self):
        migration = import_module('steamkeyvault.keys.migrations.0005_purge_finished_shares')

        class HistoricalApps:
            get_model = staticmethod(lambda app, model: apps.get_model(app, 'ShareKeyToken'))

        migration.purge_finished_shares(HistoricalApps, None)
        self.assert_only_active_is_kept()
