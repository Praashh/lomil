#!/usr/bin/env -S node
import type { Contract as End } from '../../snapshots/0718b19e55b1c1581a5bb90376b4fdb3a33a7a0f46a46d5be66d1f2c88747478/contract';
import endContract from '../../snapshots/0718b19e55b1c1581a5bb90376b4fdb3a33a7a0f46a46d5be66d1f2c88747478/contract.json' with { type: 'json' };
import {
  Migration,
  MigrationCLI,
  checkExpression,
  col,
  fn,
  lit,
  primaryKey,
  sql,
} from '@prisma/orm-postgres/migration';

export default class M extends Migration<never, End> {
  override readonly endContractJson = endContract;

  override get operations() {
    return [
      this.createSchema({ schema: 'public' }),
      this.createTable({
        schema: 'public',
        table: 'document_versions',
        columns: [
          col('created_at', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('document_id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('error_message', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('file_path', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('llm_prompt', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('llm_response', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('parsed_text', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('status', 'text', {
            notNull: true,
            default: lit('QUEUED'),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('updated_at', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('version', 'int4', { notNull: true, codecRef: { codecId: 'pg/int4@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'document_versions_status_check_55bdaf89',
            sql`"status" IN ('QUEUED', 'EXTRACTING', 'EXTRACTED', 'FAILED')`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'documents',
        columns: [
          col('created_at', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('title', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('type', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('updated_at', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'documents_type_check_1eb5acf4',
            sql`"type" IN ('INVOICE', 'LEASE', 'MARKET_REPORT')`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'extracted_values',
        columns: [
          col('carried_from_id', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('created_at', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('evidence', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('field_name', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('gap_reason', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('is_gap', 'bool', {
            notNull: true,
            default: lit(false),
            codecRef: { codecId: 'pg/bool@1' },
          }),
          col('status', 'text', {
            notNull: true,
            default: lit('PENDING'),
            codecRef: { codecId: 'pg/text@1' },
          }),
          col('updated_at', 'timestamptz(3)', {
            notNull: true,
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('value', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('version_id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'extracted_values_status_check_9d4d6a1b',
            sql`"status" IN ('PENDING', 'APPROVED', 'CORRECTED', 'CARRIED_OVER')`,
          ),
        ],
      }),
      this.createTable({
        schema: 'public',
        table: 'reviews',
        columns: [
          col('action', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('corrected_value', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('created_at', 'timestamptz(3)', {
            notNull: true,
            default: fn(sql`now()`),
            codecRef: { codecId: 'pg/timestamptz-date@1', typeParams: { precision: 3 } },
          }),
          col('id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
          col('note', 'text', { codecRef: { codecId: 'pg/text@1' } }),
          col('value_id', 'text', { notNull: true, codecRef: { codecId: 'pg/text@1' } }),
        ],
        constraints: [
          primaryKey(['id']),
          checkExpression(
            'reviews_action_check_0999a056',
            sql`"action" IN ('APPROVED', 'CORRECTED')`,
          ),
        ],
      }),
      this.addUnique({
        schema: 'public',
        table: 'document_versions',
        constraint: 'document_versions_document_id_version_key',
        columns: ['document_id', 'version'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'extracted_values',
        constraint: 'extracted_values_version_id_field_name_key',
        columns: ['version_id', 'field_name'],
      }),
      this.addUnique({
        schema: 'public',
        table: 'reviews',
        constraint: 'reviews_value_id_key',
        columns: ['value_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'document_versions',
        index: 'document_versions_document_id_idx_d3d0944e',
        columns: ['document_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'extracted_values',
        index: 'extracted_values_carried_from_id_idx_6aa376ae',
        columns: ['carried_from_id'],
      }),
      this.createIndex({
        schema: 'public',
        table: 'extracted_values',
        index: 'extracted_values_version_id_idx_2a6112e4',
        columns: ['version_id'],
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'document_versions',
        foreignKey: {
          name: 'document_versions_document_id_fkey',
          columns: ['document_id'],
          references: { schema: 'public', table: 'documents', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'extracted_values',
        foreignKey: {
          name: 'extracted_values_version_id_fkey',
          columns: ['version_id'],
          references: { schema: 'public', table: 'document_versions', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'extracted_values',
        foreignKey: {
          name: 'extracted_values_carried_from_id_fkey',
          columns: ['carried_from_id'],
          references: { schema: 'public', table: 'extracted_values', columns: ['id'] },
        },
      }),
      this.addForeignKey({
        schema: 'public',
        table: 'reviews',
        foreignKey: {
          name: 'reviews_value_id_fkey',
          columns: ['value_id'],
          references: { schema: 'public', table: 'extracted_values', columns: ['id'] },
        },
      }),
    ];
  }
}

MigrationCLI.run(import.meta.url, M);
