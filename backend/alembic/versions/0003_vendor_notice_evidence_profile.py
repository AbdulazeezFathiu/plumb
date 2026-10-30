"""vendor 72-hour notice evidence; firm Form PF threshold, sole access person, profile saved

Additive only, so the previous release keeps working against the migrated database:
- vendors.notice_72h_evidence: contract | terms | attestation | none. Existing rows map from the
  old yes/no field, whose label was "Contract requires breach notice within 72 hours":
  yes -> contract, no -> none. breach_notice_72h stays and is kept in step by the app.
- firms.private_fund_aum_150m, firms.sole_access_person: calendar inputs, default false.
- firms.profile_updated_at: when the owner last saved the profile.

Revision ID: 0003
Revises: 0002
Create Date: 2026-10-30 12:00:00
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = '0003'
down_revision: Union[str, None] = '0002'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table('vendors', schema=None) as batch_op:
        batch_op.add_column(sa.Column('notice_72h_evidence', sa.String(length=16), nullable=False,
                                      server_default='none'))
    op.execute(sa.text(
        "UPDATE vendors SET notice_72h_evidence = CASE WHEN breach_notice_72h THEN 'contract' ELSE 'none' END"
    ))
    with op.batch_alter_table('firms', schema=None) as batch_op:
        batch_op.add_column(sa.Column('private_fund_aum_150m', sa.Boolean(), nullable=False,
                                      server_default=sa.false()))
        batch_op.add_column(sa.Column('sole_access_person', sa.Boolean(), nullable=False,
                                      server_default=sa.false()))
        batch_op.add_column(sa.Column('profile_updated_at', sa.DateTime(timezone=True), nullable=True))


def downgrade() -> None:
    with op.batch_alter_table('firms', schema=None) as batch_op:
        batch_op.drop_column('profile_updated_at')
        batch_op.drop_column('sole_access_person')
        batch_op.drop_column('private_fund_aum_150m')
    with op.batch_alter_table('vendors', schema=None) as batch_op:
        batch_op.drop_column('notice_72h_evidence')
