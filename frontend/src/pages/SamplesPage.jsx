import React from 'react';
import { Button, Table, Tag, Typography } from 'antd';
import { DownloadOutlined } from '@ant-design/icons';
import { Page, Region, monoStyle } from '../shell';
import { formatSize } from '../lib';

const SCENARIOS = {
  workday_batch_flat: { label: 'Workday delivery — single folder', color: 'blue' },
  workday_batch_hierarchical: { label: 'Workday delivery — folders by department & employee', color: 'geekblue' },
  shared_drive_reconcile: { label: 'Shared drive move', color: 'cyan' },
  pfile_scans: { label: 'Paper file booklet scan', color: 'purple' },
};

export default function SamplesPage({ samples }) {
  return (
    <Page
      title="Sample Files"
      description="Example files used in this demonstration: contracts, licence records, tax forms, a 1998 personnel card, batch lists and a 44-page scanned booklet. Download any of them to try uploading into SmartDocs."
    >
      <Region title="Sample Files">
        <Table
          size="middle"
          rowKey="rel_path"
          pagination={false}
          dataSource={samples}
          columns={[
            {
              title: 'Scenario',
              dataIndex: 'rel_path',
              width: 360,
              render: (v) => {
                const s = SCENARIOS[(v || '').split('/')[0]] || { label: 'Sample file', color: 'default' };
                return <Tag color={s.color}>{s.label}</Tag>;
              },
            },
            {
              title: 'File name',
              dataIndex: 'filename',
              render: (v, f) => (
                <div>
                  <Typography.Text>{v}</Typography.Text>
                  <div>
                    <Typography.Text type="secondary" style={{ ...monoStyle, fontSize: 11 }}>
                      SHA-256 {f.sha256.slice(0, 16)}…
                    </Typography.Text>
                  </div>
                </div>
              ),
            },
            { title: 'Size', dataIndex: 'size_bytes', width: 110, render: (v) => formatSize(v) },
            {
              title: 'Action',
              width: 130,
              render: (_, f) => (
                <Button type="link" size="small" icon={<DownloadOutlined />} href={f.download_url} download={f.filename} target="_blank">
                  Download
                </Button>
              ),
            },
          ]}
        />
      </Region>

      <Region title="About This Workbench" defaultCollapsed>
        <Typography.Paragraph type="secondary" style={{ marginBottom: 0 }}>
          The workbench runs next to SmartDocs inside the Huatai network. SmartDocs stays the official record: the workbench only
          writes through SmartDocs’ controlled interfaces, and never removes a file from its source folder until SmartDocs confirms it
          is safely stored. Built on an MIT / Apache-2.0 open-source stack (FastAPI, DuckDB, SQLite full-text search, RapidOCR,
          pypdfium2).
        </Typography.Paragraph>
      </Region>
    </Page>
  );
}
