from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("leads", "0001_initial")]

    operations = [
        migrations.AddField(
            model_name="lead",
            name="telegram_pending",
            field=models.BooleanField(db_index=True, default=False, editable=False),
        ),
    ]
