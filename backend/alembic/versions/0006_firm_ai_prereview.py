"""firm switch for the optional AI pre-review of in-app marketing reviews

Additive only (one column with a server default), so the previous release keeps working against
the migrated database.

Revision ID: 0006
Revises: 0005
Create Date: 2026-11-06 20:00:00
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = '0006'
down_revision: Union[str, None] = '0005'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('firms', sa.Column('ai_prereview', sa.Boolean(), nullable=False, server_default=sa.true()))


def downgrade() -> None:
    op.drop_column('firms', 'ai_prereview')
