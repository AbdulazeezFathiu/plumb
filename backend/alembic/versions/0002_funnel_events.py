"""funnel events and report email requests

Revision ID: 0002
Revises: 0001
Create Date: 2026-10-30 09:00:00
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = '0002'
down_revision: Union[str, None] = '0001'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table('funnel_events',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('name', sa.String(length=40), nullable=False),
    sa.Column('source', sa.String(length=8), nullable=False),
    sa.Column('visit', sa.String(length=40), nullable=True),
    sa.Column('firm_id', sa.Integer(), nullable=True),
    sa.Column('path', sa.String(length=200), nullable=True),
    sa.Column('ref', sa.String(length=120), nullable=True),
    sa.Column('src', sa.String(length=80), nullable=True),
    sa.Column('props', sa.JSON(), nullable=True),
    sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
    sa.PrimaryKeyConstraint('id')
    )
    with op.batch_alter_table('funnel_events', schema=None) as batch_op:
        batch_op.create_index('ix_funnel_name_at', ['name', 'created_at'], unique=False)
        batch_op.create_index(batch_op.f('ix_funnel_events_visit'), ['visit'], unique=False)
        batch_op.create_index(batch_op.f('ix_funnel_events_firm_id'), ['firm_id'], unique=False)
        batch_op.create_index(batch_op.f('ix_funnel_events_created_at'), ['created_at'], unique=False)

    op.create_table('report_requests',
    sa.Column('id', sa.Integer(), nullable=False),
    sa.Column('scan_id', sa.String(length=32), nullable=False),
    sa.Column('email', sa.String(length=320), nullable=False),
    sa.Column('sent', sa.Boolean(), nullable=False),
    sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
    sa.PrimaryKeyConstraint('id')
    )
    with op.batch_alter_table('report_requests', schema=None) as batch_op:
        batch_op.create_index(batch_op.f('ix_report_requests_scan_id'), ['scan_id'], unique=False)
        batch_op.create_index(batch_op.f('ix_report_requests_email'), ['email'], unique=False)


def downgrade() -> None:
    op.drop_table('report_requests')
    op.drop_table('funnel_events')
