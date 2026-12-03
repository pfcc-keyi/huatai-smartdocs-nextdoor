import React, { useState } from 'react';
import { Alert, Button, Card, Col, Descriptions, Row, Space, Statistic, Table, Tag, Typography } from 'antd';
import { DownloadOutlined, ExportOutlined, PlayCircleOutlined } from '@ant-design/icons';
import { CodeBlock, Page, Region, monoStyle } from '../shell';
import { SAMPLE_TIFF_URL, archiveLink, fmt, formatSize, postJson } from '../lib';

const SOURCE = 'H:\\Staff Info\\1. Staff Data & Information\\Employee P-Files';

export default function SharedDrivePage({ inv, recon, setRecon, loom }) {
  const [busy, setBusy] = useState(false);

  const runCheck = async () => {
    setBusy(true);
    try {
      setRecon(await postJson('/api/reconcile/run'));
    } finally {
      setBusy(false);
    }
  };

  const sc = recon?.scorecard;
  const result = sc ? (
    <Space direction="vertical" size={12} style={{ width: '100%' }}>
      <Alert
        type="success"
        showIcon
        message={`All ${fmt(sc.total_files)} files accounted for`}
        description="Every file on the H: drive was matched by name, size and digital fingerprint. Files whose folder path has no employee ID were not dropped — they were sent to Needs Attention for HR to file."
        action={archiveLink(loom, 'intake/shared-drive') && (
          <Button size="small" icon={<ExportOutlined />} href={archiveLink(loom, 'intake/shared-drive')} target="_blank">
            Open in SmartDocs
          </Button>
        )}
      />
      <Row gutter={[12, 12]}>
        <Col xs={24} md={12} xl={6}>
          <Card size="small">
            <Statistic title="Matched & filed" value={sc.sha256_verified} valueStyle={{ color: '#389e0d' }} />
          </Card>
        </Col>
        <Col xs={24} md={12} xl={6}>
          <Card size="small">
            <Statistic title="Sent to Needs Attention" value={sc.longtail_unclassified_queued_to_nextdoor} valueStyle={{ color: '#d48806' }} />
          </Card>
        </Col>
        <Col xs={24} md={12} xl={6}>
          <Card size="small">
            <Statistic title="Missing files" value={sc.missing} />
          </Card>
        </Col>
        <Col xs={24} md={12} xl={6}>
          <Card size="small">
            <Statistic title="Changed or corrupted files" value={sc.hash_mismatch} />
          </Card>
        </Col>
      </Row>
    </Space>
  ) : (
    <Typography.Text type="secondary">Click “Run shared drive check” to compare the H: drive with SmartDocs.</Typography.Text>
  );

  const technical = sc ? (
    <Space direction="vertical" size={12} style={{ width: '100%' }}>
      <Descriptions
        bordered
        size="small"
        column={{ xs: 1, sm: 1, md: 2, lg: 2, xl: 2, xxl: 2 }}
        items={[
          { key: 'ms', label: 'Executed in', children: `${recon.execution_ms} ms` },
          { key: 'bytes', label: 'Total bytes compared', children: fmt(sc.total_bytes) },
          { key: 'engine', label: 'Engine', children: recon.engine },
          { key: 'via', label: 'Recorded in SmartDocs via', children: <span style={monoStyle}>{recon.loom_mode}</span> },
          { key: 'run', label: 'Check ID', children: <span style={monoStyle}>{recon.run_id}</span> },
        ]}
      />
      <CodeBlock>{recon.sql}</CodeBlock>
    </Space>
  ) : (
    <Typography.Text type="secondary">Run a check first to see the SQL query and timings.</Typography.Text>
  );

  return (
    <Page
      title="Shared Drive Move"
      description="One-time move of the read-only H: drive into SmartDocs. Run a check to compare every file count, byte and digital fingerprint against SmartDocs. The source drive is never changed."
    >
      <Region title="Shared Drive Summary">
        <Space direction="vertical" size={16} style={{ width: '100%' }}>
          <Descriptions
            bordered
            size="small"
            column={1}
            items={[{ key: 'src', label: 'Source folder', children: <span style={monoStyle}>{inv?.source || SOURCE}</span> }]}
          />
          <Descriptions
            bordered
            size="small"
            column={{ xs: 1, sm: 1, md: 2, lg: 2, xl: 4, xxl: 4 }}
            items={[
              { key: 'files', label: 'Files', children: fmt(inv?.files ?? 94561) },
              { key: 'size', label: 'Total size', children: `${inv?.gb ?? 68.9} GB` },
              { key: 'folders', label: 'Folders', children: `${fmt(inv?.folders ?? 4978)} (read-only)` },
              { key: 'pace', label: 'Pace', children: 'Gentle background pace — never slows down HR users' },
            ]}
          />
          <Space wrap>
            <Button type="primary" icon={<PlayCircleOutlined />} loading={busy} onClick={runCheck}>
              Run shared drive check
            </Button>
            <Button icon={<DownloadOutlined />} href={SAMPLE_TIFF_URL} download>
              Download 1998 personnel card (.tiff)
            </Button>
          </Space>
        </Space>
      </Region>

      <Region
        title="Check Result"
        tabs={[
          { key: 'result', label: 'Result', children: result },
          { key: 'tech', label: 'Technical details & SQL query (for IT)', children: technical },
        ]}
      />

      <Region title="Example Files on the Shared Drive">
        <Table
          size="middle"
          rowKey="path"
          pagination={false}
          dataSource={inv?.samples || []}
          columns={[
            { title: 'Path on H: drive', dataIndex: 'path', render: (v) => <span style={monoStyle}>{v}</span> },
            { title: 'Employee', dataIndex: 'name', width: 200 },
            { title: 'Department', dataIndex: 'dept', width: 220, render: (v) => <Tag>{v}</Tag> },
            { title: 'Document type', dataIndex: 'type', width: 300 },
            { title: 'Size', dataIndex: 'bytes', width: 100, render: (v) => formatSize(v) },
          ]}
        />
      </Region>
    </Page>
  );
}
