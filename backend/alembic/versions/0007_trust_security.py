"""trust and security: two-step sign-in (TOTP + recovery codes), firm "require MFA", daily
fingerprint email (opt-out + send log), cron run log; AI processing off by default for new firms

Additive only: new nullable columns or columns with server defaults, and new tables. The previous
release keeps working against the migrated database (it never reads the new columns, and its ORM
still writes ai_prereview explicitly on insert, so the changed server default does not affect it).

Revision ID: 0007
Revises: 0006
Create Date: 2026-11-06 22:00:00
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = '0007'
down_revision: Union[str, None] = '0006'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Two-step sign-in, per user. Secrets are stored encrypted (AES-GCM, key derived from
    # SESSION_SECRET), never in the clear.
    op.add_column('users', sa.Column('mfa_secret', sa.String(255), nullable=True))
    op.add_column('users', sa.Column('mfa_pending_secret', sa.String(255), nullable=True))
    op.add_column('users', sa.Column('mfa_enabled_at', sa.DateTime(timezone=True), nullable=True))
    # Last accepted 30-second TOTP step: each code is accepted once only.
    op.add_column('users', sa.Column('mfa_last_step', sa.BigInteger(), nullable=True))

    op.create_table(
        'mfa_recovery_codes',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('user_id', sa.Integer(), sa.ForeignKey('users.id'), nullable=False),
        sa.Column('code_hash', sa.String(64), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('used_at', sa.DateTime(timezone=True), nullable=True),
    )
    op.create_index('ix_mfa_recovery_codes_user_id', 'mfa_recovery_codes', ['user_id'])

    # Firm settings.
    op.add_column('firms', sa.Column('require_mfa', sa.Boolean(), nullable=False, server_default=sa.false()))
    op.add_column('firms', sa.Column('fingerprint_email', sa.Boolean(), nullable=False, server_default=sa.true()))
    op.add_column('firms', sa.Column('fingerprint_last_seq', sa.Integer(), nullable=True))
    op.add_column('firms', sa.Column('fingerprint_last_sent_at', sa.DateTime(timezone=True), nullable=True))

    # New firms start with AI processing off. Existing firms keep their stored value; only the
    # column default changes. (SQLite cannot alter a default in place, and the ORM always writes
    # the value explicitly, so this is done on Postgres only.)
    if op.get_bind().dialect.name == 'postgresql':
        op.alter_column('firms', 'ai_prereview', server_default=sa.false())

    # Each daily fingerprint email (kept OUT of the evidence chain, or the email itself would be
    # a new event every day).
    op.create_table(
        'fingerprint_emails',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('firm_id', sa.Integer(), sa.ForeignKey('firms.id'), nullable=False),
        sa.Column('chain_length', sa.Integer(), nullable=False),
        sa.Column('chain_head', sa.String(64), nullable=False),
        sa.Column('new_events', sa.Integer(), nullable=False),
        sa.Column('chain_ok', sa.Boolean(), nullable=False),
        sa.Column('recipients', sa.Text(), nullable=False),
        sa.Column('sent', sa.Boolean(), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index('ix_fingerprint_emails_firm_id', 'fingerprint_emails', ['firm_id'])

    # One row per scheduled job run (daily dispatcher): operations record, including backups.
    op.create_table(
        'cron_runs',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('job', sa.String(64), nullable=False),
        sa.Column('started_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('finished_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('ok', sa.Boolean(), nullable=False),
        sa.Column('detail', sa.JSON(), nullable=True),
    )
    op.create_index('ix_cron_runs_job_started', 'cron_runs', ['job', 'started_at'])


def downgrade() -> None:
    op.drop_index('ix_cron_runs_job_started', table_name='cron_runs')
    op.drop_table('cron_runs')
    op.drop_index('ix_fingerprint_emails_firm_id', table_name='fingerprint_emails')
    op.drop_table('fingerprint_emails')
    if op.get_bind().dialect.name == 'postgresql':
        op.alter_column('firms', 'ai_prereview', server_default=sa.true())
    with op.batch_alter_table('firms') as b:
        b.drop_column('fingerprint_last_sent_at')
        b.drop_column('fingerprint_last_seq')
        b.drop_column('fingerprint_email')
        b.drop_column('require_mfa')
    op.drop_index('ix_mfa_recovery_codes_user_id', table_name='mfa_recovery_codes')
    op.drop_table('mfa_recovery_codes')
    with op.batch_alter_table('users') as b:
        b.drop_column('mfa_last_step')
        b.drop_column('mfa_enabled_at')
        b.drop_column('mfa_pending_secret')
        b.drop_column('mfa_secret')
