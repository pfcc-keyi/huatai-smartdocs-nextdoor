import React, { useEffect, useRef, useState } from 'react';
import { Alert, Button, Descriptions, Radio, Space, Table, Tag, Typography } from 'antd';
import { ExportOutlined, FilePdfOutlined, PlayCircleOutlined, SyncOutlined, WarningOutlined } from '@ant-design/icons';
import { CodeBlock, Page, Region, monoStyle } from '../shell';
import { SAMPLE_CONTRACT_URL, archiveLink, postJson } from '../lib';

const STEPS = [
  { title: 'Wait until the file has finished arriving', plan: 'Check twice that the file size has stopped changing before touching it.' },
  { title: 'Read the batch list and keep the Chinese file name', plan: 'Match the employee and document type from the batch list. Keep the original file name exactly as sent.' },
  { title: 'File the document under the employee in SmartDocs', plan: 'Save the document under the employee and document type in SmartDocs.' },
  { title: 'Confirm the file is safely stored and verified', plan: 'Wait until SmartDocs confirms the file is stored and its fingerprint matches.' },
  { title: 'Remove the copy from the Workday SFTP folder', plan: 'Only then remove the copy from the Workday SFTP folder.' },
  { title: 'Set aside any file with a problem (keep on SFTP)', plan: 'Move any problem file to the review folder and keep the original on SFTP.' },
];

const DONE_TEXT = {
  STABILITY_WAIT: 'The file size stayed the same on two checks, so it had fully arrived.',
  MANIFEST_PARSE: 'Matched to 陳大文 Chan Tai Man (HTHK-1001) · Employment Contract. The Chinese file name is kept exactly as sent.',
  LOOM_HANDLER_POST: 'Filed under the employee in SmartDocs.',
  OUTBOX_COMMITTED_POLL: 'SmartDocs confirmed the file is stored and its fingerprint matches the original.',
  SFTP_SAFE_DELETE: 'Removed from the SFTP folder after storage was confirmed.',
  QUARANTINE_ISOLATION: 'No problem files in this batch.',
};

const PROBLEM_TEXT = {
  STABILITY_WAIT: 'The file size stayed the same on two checks, so it had fully arrived.',
  MANIFEST_PARSE: 'The batch list has no employee ID for UNKNOWN_無員工編號_異常檔.pdf.',
  LOOM_HANDLER_POST: 'Recorded in SmartDocs as “Set aside – needs checking”, not filed under any employee.',
  OUTBOX_COMMITTED_POLL: 'Kept safely in SmartDocs so HR can inspect it.',
  SFTP_DELETE_BLOCKED: 'Not removed from SFTP, because this batch has a problem file.',
  QUARANTINE_ISOLATION: 'Moved to the review folder. The original stays on SFTP.',
};

const RESULT_TAG = {
  passed: { color: 'success', text: 'Done' },
  warning: { color: 'warning', text: 'Needs attention' },
  blocked_safe: { color: 'processing', text: 'Kept on SFTP' },
  triggered: { color: 'orange', text: 'Set aside' },
  armed: { color: 'default', text: 'Nothing to set aside' },
};

const LAYOUTS = {
  flat: 'Files arrive in /sftp/workday/outbound/ together with one batch list.',
  hierarchical: 'Files arrive under /sftp/workday/outbound/{department}/{employee}/{document type}/.',
};

export default function WorkdayPage({ loom, refreshLoom }) {
  const [mode, setMode] = useState('flat');
  const [run, setRun] = useState(null);
  const [visible, setVisible] = useState(0);
  const [busy, setBusy] = useState(false);
  const timers = useRef([]);

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const receive = async (problem) => {
    timers.current.forEach(clearTimeout);
    setBusy(true);
    setRun(null);
    setVisible(0);
    try {
      const result = await postJson('/api/workday/run', { mode, inject_corrupt: problem });
      setRun(result);
      timers.current = (result.steps || []).map((_, i) => setTimeout(() => setVisible(i + 1), 450 * (i + 1)));
      refreshLoom();
    } finally {
      setBusy(false);
    }
  };

  const steps = run?.steps || [];
  const problem = steps.some((s) => s.code === 'SFTP_DELETE_BLOCKED');
  const finished = run && visible >= steps.length;

  const rows = STEPS.map((step, i) => {
    const actual = steps[i];
    if (!run) return { key: i + 1, no: i + 1, title: step.title, text: step.plan, tag: { color: 'default', text: 'Waiting' } };
    if (i < visible && actual) {
      const text = (problem ? PROBLEM_TEXT : DONE_TEXT)[actual.code] || actual.detail;
      return { key: i + 1, no: i + 1, title: actual.title || step.title, text, tag: RESULT_TAG[actual.status] || { color: 'default', text: actual.status } };
    }
    if (i === visible) return { key: i + 1, no: i + 1, title: step.title, text: step.plan, tag: { color: 'processing', text: 'In progress', spin: true } };
    return { key: i + 1, no: i + 1, title: step.title, text: step.plan, tag: { color: 'default', text: 'Waiting' } };
  });

  const stepColumns = [
    { title: '#', dataIndex: 'no', width: 56 },
    { title: 'Step', dataIndex: 'title', width: 340, render: (v) => <Typography.Text strong>{v}</Typography.Text> },
    { title: 'What happened', dataIndex: 'text' },
    {
      title: 'Result',
      dataIndex: 'tag',
      width: 170,
      render: (t) => (
        <Tag color={t.color} icon={t.spin ? <SyncOutlined spin /> : undefined}>
          {t.text}
        </Tag>
      ),
    },
  ];

  const outcome = finished && (problem ? (
    <Alert
      type="warning"
      showIcon
      message="Problem file set aside"
      description="UNKNOWN_無員工編號_異常檔.pdf has no employee ID. It was moved to the review folder and kept on the SFTP server, so nothing is lost. HR can fix it from Needs Attention in SmartDocs."
      action={archiveLink(loom, 'work/attention') && (
        <Button size="small" icon={<ExportOutlined />} href={archiveLink(loom, 'work/attention')} target="_blank">
          Open Needs Attention
        </Button>
      )}
    />
  ) : (
    <Alert
      type="success"
      showIcon
      message="Batch complete"
      description={`${run.deleted?.file || '陳大文_僱傭合約_2026.pdf'} is filed under 陳大文 Chan Tai Man (HTHK-1001) and has been removed from the Workday SFTP folder.`}
      action={archiveLink(loom, 'intake/workday') && (
        <Button size="small" icon={<ExportOutlined />} href={archiveLink(loom, 'intake/workday')} target="_blank">
          Open in SmartDocs
        </Button>
      )}
    />
  ));

  const technical = run ? (
    <Space direction="vertical" size={12} style={{ width: '100%' }}>
      <Descriptions
        bordered
        size="small"
        column={{ xs: 1, sm: 1, md: 2, lg: 2, xl: 2, xxl: 2 }}
        items={[
          { key: 'batch', label: 'Delivery ID', children: <span style={monoStyle}>{run.batch_id}</span> },
          { key: 'root', label: 'SFTP folder', children: <span style={monoStyle}>{run.sftp_root}</span> },
          { key: 'doc', label: 'SmartDocs document ID', children: <span style={monoStyle}>{run.doc_id || '—'}</span> },
          { key: 'path', label: 'Write path', children: <span style={monoStyle}>{run.loom_mode}</span> },
        ]}
      />
      <Table
        size="small"
        rowKey="step"
        pagination={false}
        dataSource={steps}
        columns={[
          { title: '#', dataIndex: 'step', width: 56 },
          { title: 'Step code', dataIndex: 'code', width: 230, render: (v) => <span style={monoStyle}>{v}</span> },
          { title: 'Detail', dataIndex: 'detail' },
          { title: 'Time', dataIndex: 'ms', width: 90, render: (v) => `${v} ms` },
          { title: 'Status', dataIndex: 'status', width: 120, render: (v) => <span style={monoStyle}>{v}</span> },
        ]}
      />
      <CodeBlock>{JSON.stringify({ outbox_status: run.outbox_status, delete_confirm: run.delete_confirm }, null, 2)}</CodeBlock>
    </Space>
  ) : (
    <Typography.Text type="secondary">Receive a batch first to see the step codes and timings.</Typography.Text>
  );

  const setAside = run?.quarantine || [];

  return (
    <Page
      title="Workday Deliveries"
      description="Workday drops new documents and a batch list into the SFTP folder. Choose the folder layout, then receive a batch to watch each file being checked, filed under the employee, and removed from SFTP only after SmartDocs confirms it is safely stored. Problem files are set aside and stay on SFTP."
    >
      <Region title="Receive a Workday Batch">
        <Space direction="vertical" size={16} style={{ width: '100%' }}>
          <div>
            <Typography.Text strong style={{ display: 'block', marginBottom: 8 }}>
              Folder layout
            </Typography.Text>
            <Radio.Group
              optionType="button"
              buttonStyle="solid"
              value={mode}
              onChange={(e) => setMode(e.target.value)}
              options={[
                { label: 'Single SFTP folder', value: 'flat' },
                { label: 'Folders by department & employee', value: 'hierarchical' },
              ]}
            />
            <Typography.Text type="secondary" style={{ display: 'block', marginTop: 8 }}>
              {LAYOUTS[mode]} Both layouts follow the same intake rules.
            </Typography.Text>
          </div>
          <Space wrap>
            <Button type="primary" icon={<PlayCircleOutlined />} loading={busy} onClick={() => receive(false)}>
              Receive a Workday batch now
            </Button>
            <Button danger icon={<WarningOutlined />} disabled={busy} onClick={() => receive(true)}>
              Test a file with a missing employee ID
            </Button>
            <Button icon={<FilePdfOutlined />} href={SAMPLE_CONTRACT_URL} target="_blank">
              Preview sample contract (陳大文_僱傭合約_2026.pdf)
            </Button>
          </Space>
        </Space>
      </Region>

      <Region
        title="Batch Progress"
        tabs={[
          {
            key: 'steps',
            label: 'Steps',
            children: (
              <Space direction="vertical" size={12} style={{ width: '100%' }}>
                {outcome}
                <Table size="middle" pagination={false} dataSource={rows} columns={stepColumns} />
              </Space>
            ),
          },
          { key: 'tech', label: 'Technical details (for IT)', children: technical },
        ]}
      />

      {setAside.length > 0 && (
        <Region title="Files Set Aside">
          <Table
            size="middle"
            rowKey={(r) => `${r.batch}-${r.file}`}
            pagination={false}
            dataSource={setAside}
            columns={[
              { title: 'Delivery', dataIndex: 'batch', width: 200, render: (v) => <span style={monoStyle}>{v}</span> },
              { title: 'File name', dataIndex: 'file' },
              { title: 'Reason', dataIndex: 'reason', width: 260, render: () => 'No employee ID in the batch list' },
              { title: 'What happened', dataIndex: 'action', width: 360, render: () => <Tag color="orange">Set aside in SmartDocs · original kept on SFTP</Tag> },
            ]}
          />
        </Region>
      )}
    </Page>
  );
}
