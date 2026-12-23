from django.db import migrations
from django.db.models import Q
from django.utils import timezone


def purge_finished_shares(apps, schema_editor):
    """Shared keys used to be stored in plain text, and kept once revealed or expired."""
    share_key_token = apps.get_model('keys', 'share_key_token')
    share_key_token.objects.filter(
        Q(revealed_at__isnull=False) | Q(expires_at__lte=timezone.now())
    ).update(shared_key='')


class Migration(migrations.Migration):

    dependencies = [
        ('keys', '0004_share_key_token_message_sent_at'),
    ]

    operations = [
        migrations.RunPython(purge_finished_shares, migrations.RunPython.noop),
    ]
