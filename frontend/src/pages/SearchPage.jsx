import React, { useState } from 'react';
import { Alert, Button, Descriptions, Empty, Input, List, Select, Space, Table, Tag, Typography } from 'antd';
import { FileTextOutlined } from '@ant-design/icons';
import { Page, Region, monoStyle } from '../shell';
import { api } from '../lib';

const QUICK_TERMS = ['持牌代表', 'SFC Type 4', '競業限制', 'Bonus'];

export default function SearchPage({ inv }) {
  const [q, setQ] = useState('持牌代表');
  const [dept, setDept] = useState('ALL');
  const [search, setSearch] = useState(null);
  const [busy, setBusy] = useState(false);

  const run = async (term = q, viewer = dept) => {
    setBusy(true);
    try {
      setSearch(await api(`/api/search?q=${encodeURIComponent(term)}&viewer_dept=${encodeURIComponent(viewer)}`));
    } finally {
      setBusy(false);
    }
  };

  const candidates = search?.step1_fts_candidates || [];
  const results = search?.results || [];
  const hidden = candidates.length - results.length;
  const shownIds = new Set(results.map((r) => r.doc_id));

  const resultsTab = search ? (
    <Space direction="vertical" size={12} style={{ width: '100%' }}>
      {hidden > 0 && (
        <Alert
          type="warning"
          showIcon
          message={`Showing ${results.length} of ${candidates.length} matching documents`}
          description={`${hidden} result${hidden > 1 ? 's' : ''} from other departments ${hidden > 1 ? 'were' : 'was'} hidden based on your department access. Their text is never shown.`}
        />
      )}
      {results.length ? (
        <List
          itemLayout="vertical"
          dataSource={results}
          renderItem={(r) => (
            <List.Item key={r.doc_id}>
              <List.Item.Meta
                avatar={<FileTextOutlined style={{ fontSize: 18, color: '#1677ff' }} />}
                title={r.title}
                description={<Tag>{r.dept}</Tag>}
              />
              <div className="nd-snippet" dangerouslySetInnerHTML={{ __html: r.snippet }} />
            </List.Item>
          )}
        />
      ) : (
        <Empty description="No documents you are allowed to view match this search." />
      )}
    </Space>
  ) : (
    <Typography.Text type="secondary">Type a word or pick a quick search, then click Search.</Typography.Text>
  );

  const techTab = search ? (
    <Space direction="vertical" size={12} style={{ width: '100%' }}>
      <Descriptions
        bordered
        size="small"
        column={1}
        items={[
          { key: 'engine', label: 'Search index', children: search.engine },
          { key: 'step2', label: 'Permission step', children: search.step2 },
        ]}
      />
      <Table
        size="small"
        rowKey="doc_id"
        pagination={false}
        dataSource={candidates}
        columns={[
          { title: 'Step 1 — matching document ID', dataIndex: 'doc_id', render: (v) => <span style={monoStyle}>{v}</span> },
          { title: 'Department', dataIndex: 'dept', width: 260 },
          {
            title: 'Step 2 — shown to this viewer',
            width: 220,
            render: (_, r) => (shownIds.has(r.doc_id) ? <Tag color="success">Shown</Tag> : <Tag>Hidden</Tag>),
          },
        ]}
      />
    </Space>
  ) : (
    <Typography.Text type="secondary">Run a search first to see how results are filtered.</Typography.Text>
  );

  return (
    <Page
      title="Search Documents"
      description="Search the text inside every document in Traditional Chinese, Simplified Chinese or English. Results are filtered by department access before any text is shown — finding a match does not mean you can read it."
    >
      <Region title="Search">
        <Space direction="vertical" size={12} style={{ width: '100%' }}>
          <Space wrap>
            <Input.Search
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onSearch={(v) => run(v)}
              enterButton="Search"
              allowClear
              loading={busy}
              placeholder="Search document contents"
              style={{ width: 420 }}
            />
            <Typography.Text type="secondary">Viewing as</Typography.Text>
            <Select
              value={dept}
              onChange={(v) => {
                setDept(v);
                if (search) run(q, v);
              }}
              style={{ minWidth: 260 }}
              options={[{ label: 'All departments (HR Admin)', value: 'ALL' }, ...(inv?.departments || []).map((d) => ({ label: d, value: d }))]}
            />
          </Space>
          <Space wrap size={8}>
            <Typography.Text type="secondary">Quick search:</Typography.Text>
            {QUICK_TERMS.map((t) => (
              <Button
                key={t}
                size="small"
                onClick={() => {
                  setQ(t);
                  run(t);
                }}
              >
                {t}
              </Button>
            ))}
          </Space>
        </Space>
      </Region>

      <Region
        title="Results"
        tabs={[
          { key: 'results', label: 'Results', children: resultsTab },
          { key: 'tech', label: 'How permission filtering works (for IT)', children: techTab },
        ]}
      />

      <Region title="How Long Documents Are Kept" defaultCollapsed>
        <Space direction="vertical" size={8} style={{ width: '100%' }}>
          <Descriptions
            bordered
            size="small"
            column={1}
            items={[
              { key: 'eo', label: 'Employment records', children: 'Keep 6 months after leaving' },
              { key: 'ird', label: 'Tax & payroll records (e.g. IR56B)', children: 'Keep 7 years' },
              { key: 'pdpo', label: 'Former employee personal data', children: 'Keep up to 7 years after leaving' },
              { key: 'sfc', label: 'Licensed representative records', children: "Kept inside Huatai's own environment" },
            ]}
          />
          <Typography.Text type="secondary">
            Archived documents stay safely stored but leave day-to-day lists. Exact periods are subject to Huatai Compliance confirmation.
          </Typography.Text>
        </Space>
      </Region>
    </Page>
  );
}
