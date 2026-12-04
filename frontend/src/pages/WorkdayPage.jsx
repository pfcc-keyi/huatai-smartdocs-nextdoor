import React, { useCallback, useEffect, useState } from 'react';
import { Badge, Button, Descriptions, Empty, Space, Table, Tag, Typography, message } from 'antd';
import { SyncOutlined } from '@ant-design/icons';
import { Page, Region, monoStyle } from '../shell';
import { api, formatSize, postJson } from '../lib';

const OUTCOME = {
  filed: { color: 'success', text: 'Filed' },
  needs_review: { color: 'warning', text: 'Needs review' },
  duplicate: { color: 'default', text: 'Already received' },
  rejected: { color: 'error', text: 'Not accepted' },
  missing: { color: 'default', text: 'Not delivered' },
};

const STEP_STATUS = { ok: 'success', warn: 'warning', fail: 'error' };

const shortTime = (iso) => (iso ? iso.slice(0, 16).replace('T', ' ') : '—');

function StepTable({ steps }) {
  return (
    <Table
      size="small"
      rowKey={(s, i) => `${s.code}-${i}`}
      pagination={false}
      dataSource={steps}
      columns={[
        { title: 'Step', dataIndex: 'code', width: 220, render: (v) => <span style={monoStyle}>{v}</span> },
        { title: 'Detail', dataIndex: 'detail' },
        { title: 'Time', dataIndex: 'ms', width: 90, render: (v) => `${v} ms` },
        {
          title: 'Status',
          dataIndex: 'status',
          width: 90,
          render: (v) => <Badge status={STEP_STATUS[v] || 'default'} text={v} />,
        },
      ]}
    />
  );
}

function DeliveryFiles({ delivery }) {
  return (
    <Table
      size="small"
      rowKey="line_no"
      pagination={false}
      dataSource={delivery.files}
      expandable={{ expandedRowRender: (f) => <StepTable steps={f.steps || []} /> }}
      columns={[
        { title: '#', dataIndex: 'line_no', width: 48 },
        { title: 'Path on SFTP', dataIndex: 'source_rel_path', render: (v) => <span style={monoStyle}>{v}</span> },
        { title: 'Employee ID', dataIndex: 'employee_ref', width: 120, render: (v) => v || '—' },
        { title: 'Type sent', dataIndex: 'doc_type_ref', width: 190, render: (v) => v || '—' },
        { title: 'Size', dataIndex: 'size_bytes', width: 90, render: (v) => (v == null ? '—' : formatSize(v)) },
        {
          title: 'SHA-256',
          dataIndex: 'sha256',
          width: 130,
          render: (v) => (v ? <span style={monoStyle} title={v}>{v.slice(0, 12)}…</span> : '—'),
        },
        {
          title: 'Outcome',
          dataIndex: 'outcome',
          width: 130,
          render: (v) => <Tag color={OUTCOME[v]?.color}>{OUTCOME[v]?.text || v}</Tag>,
        },
        { title: 'SFTP', dataIndex: 'sftp_action', width: 110, render: (v) => v || '—' },
        { title: 'SmartDocs ID', dataIndex: 'doc_id', width: 170, render: (v, f) => <span style={monoStyle}>{v || f.duplicate_of || '—'}</span> },
      ]}
    />
  );
}

export default function WorkdayPage() {
  const [status, setStatus] = useState(null);
  const [folder, setFolder] = useState(null);
  const [log, setLog] = useState([]);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    api('/api/workday/status').then(setStatus).catch(() => {});
    api('/api/workday/sftp').then(setFolder).catch(() => {});
    api('/api/workday/log').then((d) => setLog(d.deliveries || [])).catch(() => {});
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const checkNow = async () => {
    setBusy(true);
    try {
      const res = await postJson('/api/workday/check');
      message.info(res.summary || 'Check finished');
      load();
    } finally {
      setBusy(false);
    }
  };

  const settings = status?.settings || {};
  const folderRows = [
    ...(folder?.waiting || []).map((f) => ({ ...f, where: 'Waiting to be collected' })),
    ...(folder?.errors || []).map((f) => ({ ...f, where: 'Left for Workday to resend' })),
  ];

  return (
    <Page
      title="Workday Connector"
      description="Technical view of the Workday SFTP collector for IT: settings, what is in the SFTP folder now, and a step-by-step log of every delivery. HR sees the same deliveries in SmartDocs under Imports › Workday."
    >
      <Region
        title="Connection"
        extra={
          <Button size="small" icon={<SyncOutlined />} loading={busy} onClick={checkNow}>
            Check now
          </Button>
        }
      >
        <Space direction="vertical" size={12} style={{ width: '100%' }}>
          <Space size={16} wrap>
            <Badge status={status?.connected ? 'success' : 'error'} text={status?.connected ? 'Connected to SmartDocs' : 'SmartDocs not reachable'} />
            <Typography.Text type="secondary">
              Last check {status?.last_check_label || '—'} · Next check {status?.next_check_label || '—'} · {status?.last_check_summary || ''}
            </Typography.Text>
            {status?.last_error && <Typography.Text type="danger">{status.last_error}</Typography.Text>}
          </Space>
          <Descriptions
            bordered
            size="small"
            column={1}
            labelStyle={{ width: 200 }}
            items={[
              { key: 'source', label: 'Source', children: settings.source },
              { key: 'host', label: 'SFTP host', children: <span style={monoStyle}>{settings.sftp_host}</span> },
              { key: 'folder', label: 'Folder', children: <span style={monoStyle}>{settings.folder} ({settings.local_path})</span> },
              { key: 'every', label: 'Check interval', children: `${settings.check_every_minutes ?? '—'} minutes` },
              { key: 'layout', label: 'Folder structure', children: settings.folder_structure },
              { key: 'remove', label: 'Removal rule', children: settings.removal_rule },
              { key: 'errors', label: 'Damaged files', children: settings.damaged_files },
            ]}
          />
        </Space>
      </Region>

      <Region title="SFTP Folder Now">
        {folderRows.length ? (
          <Table
            size="small"
            rowKey="path"
            pagination={false}
            dataSource={folderRows}
            columns={[
              { title: 'Path', dataIndex: 'path', render: (v) => <span style={monoStyle}>{v}</span> },
              { title: 'Size', dataIndex: 'size_bytes', width: 110, render: (v) => formatSize(v) },
              { title: 'Modified', dataIndex: 'modified', width: 160 },
              { title: 'State', dataIndex: 'where', width: 220 },
            ]}
          />
        ) : (
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="The outbound folder is empty" />
        )}
      </Region>

      <Region title="Processing Log">
        {log.length ? (
          <Table
            size="small"
            rowKey={(d) => `${d.batch_id}-${d.processed_at}`}
            pagination={false}
            dataSource={log}
            expandable={{ expandedRowRender: (d) => <DeliveryFiles delivery={d} /> }}
            columns={[
              { title: 'Delivery', dataIndex: 'batch_id', width: 190, render: (v) => <span style={monoStyle}>{v}</span> },
              { title: 'Received', dataIndex: 'received_at', width: 150, render: shortTime },
              { title: 'Processed', dataIndex: 'processed_at', width: 150, render: shortTime },
              { title: 'Matched by', dataIndex: 'match_method', width: 120 },
              { title: 'Batch file', dataIndex: 'manifest_name', render: (v) => (v ? <span style={monoStyle}>{v}</span> : '—') },
              { title: 'Files', width: 70, render: (_, d) => d.files.length },
              {
                title: 'Reported to SmartDocs',
                dataIndex: 'recorded',
                width: 190,
                render: (v, d) => (v ? <Badge status="success" text="hr_record_workday_delivery" /> : <Badge status="error" text={d.error || 'Not recorded'} />),
              },
            ]}
          />
        ) : (
          <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="No deliveries processed since this service started" />
        )}
      </Region>
    </Page>
  );
}
