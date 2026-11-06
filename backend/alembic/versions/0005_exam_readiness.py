"""exam readiness: policy manuals, annual reviews, team invites, Form CRS delivery log

Additive only (four new tables, no change to existing ones), so the previous release keeps
working against the migrated database and a rollback of the app needs no downgrade.

Revision ID: 0005
Revises: 0004
Create Date: 2026-11-06 12:00:00
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = '0005'
down_revision: Union[str, None] = '0004'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        'policy_manuals',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('firm_id', sa.Integer(), sa.ForeignKey('firms.id'), nullable=False),
        sa.Column('version', sa.Integer(), nullable=False),
        sa.Column('title', sa.String(length=255), nullable=False),
        sa.Column('answers', sa.JSON(), nullable=False),
        sa.Column('content', sa.Text(), nullable=False),
        sa.Column('content_sha256', sa.String(length=64), nullable=False),
        sa.Column('generator', sa.String(length=32), nullable=False),
        sa.Column('status', sa.String(length=16), nullable=False),
        sa.Column('supersedes_id', sa.Integer(), sa.ForeignKey('policy_manuals.id'), nullable=True),
        sa.Column('created_by', sa.Integer(), sa.ForeignKey('users.id'), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('adopted_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('adopted_by', sa.Integer(), sa.ForeignKey('users.id'), nullable=True),
        sa.Column('effective_date', sa.Date(), nullable=True),
        sa.Column('signed_name', sa.String(length=255), nullable=True),
        sa.Column('signed_title', sa.String(length=255), nullable=True),
        sa.UniqueConstraint('firm_id', 'version', name='uq_policy_firm_version'),
    )
    op.create_index('ix_policy_manuals_firm_id', 'policy_manuals', ['firm_id'])

    op.create_table(
        'annual_reviews',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('firm_id', sa.Integer(), sa.ForeignKey('firms.id'), nullable=False),
        sa.Column('period_start', sa.Date(), nullable=False),
        sa.Column('period_end', sa.Date(), nullable=False),
        sa.Column('status', sa.String(length=16), nullable=False),
        sa.Column('answers', sa.JSON(), nullable=False),
        sa.Column('summary', sa.Text(), nullable=True),
        sa.Column('actions', sa.Text(), nullable=True),
        sa.Column('facts', sa.JSON(), nullable=True),
        sa.Column('report_sha256', sa.String(length=64), nullable=True),
        sa.Column('signed_name', sa.String(length=255), nullable=True),
        sa.Column('signed_title', sa.String(length=255), nullable=True),
        sa.Column('created_by', sa.Integer(), sa.ForeignKey('users.id'), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('completed_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('completed_by', sa.Integer(), sa.ForeignKey('users.id'), nullable=True),
    )
    op.create_index('ix_annual_reviews_firm_id', 'annual_reviews', ['firm_id'])

    op.create_table(
        'invites',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('firm_id', sa.Integer(), sa.ForeignKey('firms.id'), nullable=False),
        sa.Column('email', sa.String(length=320), nullable=False),
        sa.Column('role', sa.String(length=16), nullable=False),
        sa.Column('token_hash', sa.String(length=64), nullable=False),
        sa.Column('created_by', sa.Integer(), sa.ForeignKey('users.id'), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('expires_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('accepted_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('revoked_at', sa.DateTime(timezone=True), nullable=True),
    )
    op.create_index('ix_invites_firm_id', 'invites', ['firm_id'])
    op.create_index('ix_invites_email', 'invites', ['email'])
    op.create_index('ix_invites_token_hash', 'invites', ['token_hash'], unique=True)

    op.create_table(
        'crs_deliveries',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('firm_id', sa.Integer(), sa.ForeignKey('firms.id'), nullable=False),
        sa.Column('delivered_on', sa.Date(), nullable=False),
        sa.Column('occasion', sa.String(length=32), nullable=False),
        sa.Column('method', sa.String(length=32), nullable=False),
        sa.Column('crs_version_date', sa.Date(), nullable=True),
        sa.Column('recipients', sa.Integer(), nullable=False),
        sa.Column('reference', sa.String(length=255), nullable=True),
        sa.Column('notes', sa.Text(), nullable=True),
        sa.Column('created_by', sa.Integer(), sa.ForeignKey('users.id'), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index('ix_crs_deliveries_firm_id', 'crs_deliveries', ['firm_id'])


def downgrade() -> None:
    op.drop_index('ix_crs_deliveries_firm_id', table_name='crs_deliveries')
    op.drop_table('crs_deliveries')
    op.drop_index('ix_invites_token_hash', table_name='invites')
    op.drop_index('ix_invites_email', table_name='invites')
    op.drop_index('ix_invites_firm_id', table_name='invites')
    op.drop_table('invites')
    op.drop_index('ix_annual_reviews_firm_id', table_name='annual_reviews')
    op.drop_table('annual_reviews')
    op.drop_index('ix_policy_manuals_firm_id', table_name='policy_manuals')
    op.drop_table('policy_manuals')
