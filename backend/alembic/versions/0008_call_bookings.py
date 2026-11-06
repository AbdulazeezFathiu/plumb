"""book-a-call slot bookings

Additive only (one new table), so the previous release keeps working against the migrated
database. Written against 0006 while another lane added 0007; repoint down_revision at merge.

Revision ID: 0008
Revises: 0006
Create Date: 2026-11-06 22:00:00
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = '0008'
down_revision: Union[str, None] = '0007'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table('call_bookings',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('name', sa.String(length=120), nullable=False),
    sa.Column('firm', sa.String(length=200), nullable=True),
    sa.Column('email', sa.String(length=320), nullable=False),
    sa.Column('note', sa.Text(), nullable=True),
    sa.Column('timezone', sa.String(length=64), nullable=True),
    sa.Column('source', sa.String(length=80), nullable=True),
    sa.Column('slot_start', sa.DateTime(timezone=True), nullable=False),
    sa.Column('active_slot', sa.String(length=32), nullable=True),
    sa.Column('status', sa.String(length=16), nullable=False),
    sa.Column('cancel_token', sa.String(length=64), nullable=False),
    sa.Column('is_test', sa.Boolean(), nullable=False),
    sa.Column('alerted', sa.Boolean(), nullable=False),
    sa.Column('confirmation_sent', sa.Boolean(), nullable=False),
    sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
    sa.Column('cancelled_at', sa.DateTime(timezone=True), nullable=True),
    sa.PrimaryKeyConstraint('id'),
    sa.UniqueConstraint('active_slot', name='uq_call_bookings_active_slot'),
    sa.UniqueConstraint('cancel_token', name='uq_call_bookings_cancel_token'),
    )
    with op.batch_alter_table('call_bookings', schema=None) as batch_op:
        batch_op.create_index(batch_op.f('ix_call_bookings_email'), ['email'], unique=False)
        batch_op.create_index(batch_op.f('ix_call_bookings_slot_start'), ['slot_start'], unique=False)
        batch_op.create_index(batch_op.f('ix_call_bookings_created_at'), ['created_at'], unique=False)


def downgrade() -> None:
    op.drop_table('call_bookings')
