import React, { useMemo, useState } from 'react';
import { Alert, App as AntApp, Button, Checkbox, Col, Collapse, Descriptions, Result, Row, Space, Table, Tag, Tooltip, Typography } from 'antd';
import { CheckCircleOutlined, ExportOutlined, FilePdfOutlined } from '@ant-design/icons';
import { CodeBlock, Page, Region } from '../shell';
import { SAMPLE_BOOKLET_URL, archiveLink, postJson } from '../lib';

const EMPLOYEE = '陳大文 Chan Tai Man (HTHK-1001)';

function pagesLabel(start, end) {
  return start === end ? String(start) : `${start}–${end}`;
}

function PageTile({ page, docNo, active }) {
  const [imageFailed, setImageFailed] = useState(false);
  const border = page.blank ? '#ffccc7' : active ? '#1677ff' : '#f0f0f0';
  return (
    <Tooltip title={page.blank ? 'Blank back-page — removed automatically' : `Document ${docNo}`}>
      <div
        style={{
          border: `1px solid ${border}`,
          boxShadow: active ? '0 0 0 2px #e6f4ff' : undefined,
          background: page.blank ? '#fff2f0' : '#fff',
          borderRadius: 6,
          padding: 6,
          display: 'flex',
          flexDirection: 'column',
          gap: 6,
        }}
      >
        <div style={{ aspectRatio: '3 / 4', border: '1px solid #f0f0f0', borderRadius: 4, overflow: 'hidden', background: '#fafafa' }}>
          {!imageFailed ? (
            <img
              src={`/api/pfile/page/${page.page}.png`}
              alt={`Page ${page.page}`}
              loading="lazy"
              onError={() => setImageFailed(true)}
              style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
            />
          ) : (
            !page.blank && (
              <div style={{ padding: 8 }}>
                {[92, 70, 84, 60, 76, 52].map((w, i) => (
                  <div key={i} style={{ height: 3, width: `${w}%`, background: '#e8e8e8', borderRadius: 2, marginBottom: 5 }} />
                ))}
              </div>
            )
          )}
        </div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 4 }}>
          <Typography.Text style={{ fontSize: 12 }}>p.{page.page}</Typography.Text>
          {page.blank ? (
            <Tag color="error" style={{ marginInlineEnd: 0, fontSize: 11, lineHeight: '18px' }}>Blank</Tag>
          ) : (
            <Tag color="blue" style={{ marginInlineEnd: 0, fontSize: 11, lineHeight: '18px' }}>Doc {docNo}</Tag>
          )}
        </div>
      </div>
    </Tooltip>
  );
}

export default function PaperFilePage({ book, docs, setDocs, confirmed, setConfirmed, loom }) {
  const { modal, message } = AntApp.useApp();
  const [hideBlank, setHideBlank] = useState(true);
  const [activeId, setActiveId] = useState(null);
  const [busy, setBusy] = useState(false);

  const pages = useMemo(() => (book?.pages || []).filter((p) => !hideBlank || !p.blank), [book, hideBlank]);
  const docNoForPage = (n) => docs.findIndex((d) => n >= d.start && n <= d.end) + 1;
  const activeDoc = docs.find((d) => d.id === activeId);

  const combineWithNext = (i) =>
    setDocs((ds) => {
      if (i >= ds.length - 1) return ds;
      const next = [...ds];
      next[i] = { ...next[i], end: next[i + 1].end, pages: pagesLabel(next[i].start, next[i + 1].end), title: `${next[i].title} + ${next[i + 1].title}` };
      next.splice(i + 1, 1);
      return next;
    });

  const splitPages = (i) =>
    setDocs((ds) => {
      const d = ds[i];
      if (d.end <= d.start) return ds;
      const next = [...ds];
      next.splice(
        i,
        1,
        { ...d, end: d.start, pages: pagesLabel(d.start, d.start) },
        { ...d, id: Date.now(), start: d.start + 1, pages: pagesLabel(d.start + 1, d.end), title: `${d.title} (part 2)` },
      );
      return next;
    });

  const confirm = () =>
    modal.confirm({
      title: `Create ${docs.length} documents in ${EMPLOYEE}'s file?`,
      content: 'Each document is added to SmartDocs under the employee with its document type. Review anything marked “Please check” first.',
      okText: 'Confirm & create',
      cancelText: 'Cancel',
      onOk: async () => {
        setBusy(true);
        try {
          const res = await postJson('/api/pfile/confirm', { employee: 'HTHK-1001', doc_count: docs.length, splits: docs });
          setConfirmed(res);
          message.success(`${res.docs_committed || docs.length} documents created in SmartDocs`);
        } finally {
          setBusy(false);
        }
      },
    });

  const reviewAgain = () => {
    setConfirmed(null);
    setDocs(book?.docs || []);
    setActiveId(null);
  };

  if (!book) return null;
  const needsCheck = docs.filter((d) => d.confidence < 0.85).length;

  return (
    <Page
      title="Paper File Review"
      description="Check a scanned paper booklet page by page. Blank back-pages are hidden automatically. Adjust the proposed document breaks if needed, then confirm. Nothing is added to the employee's official file until you confirm."
    >
      <Region title="Scanned Booklet">
        <Space direction="vertical" size={16} style={{ width: '100%' }}>
          <Descriptions
            bordered
            size="small"
            column={{ xs: 1, sm: 1, md: 2, lg: 2, xl: 4, xxl: 4 }}
            items={[
              { key: 'emp', label: 'Employee', children: EMPLOYEE },
              { key: 'images', label: 'Scanned images', children: book.duplex_images ?? 44 },
              { key: 'blank', label: 'Blank back-pages', children: `${book.blank_back_pages ?? 4} (removed automatically)` },
              { key: 'docs', label: 'Documents found', children: docs.length },
            ]}
          />
          <Space wrap>
            <Checkbox checked={hideBlank} onChange={(e) => setHideBlank(e.target.checked)}>
              Hide {book.blank_back_pages ?? 4} blank back-pages
            </Checkbox>
            <Button icon={<FilePdfOutlined />} href={SAMPLE_BOOKLET_URL} target="_blank">
              Open full 44-page scanned PDF
            </Button>
          </Space>
        </Space>
      </Region>

      <Row gutter={[12, 12]}>
        <Col xs={24} xl={10}>
          <Region title={`Scanned Pages (${pages.length})`}>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(92px, 1fr))',
                gap: 8,
                maxHeight: 640,
                overflow: 'auto',
                paddingRight: 4,
              }}
            >
              {pages.map((p) => (
                <PageTile
                  key={p.page}
                  page={p}
                  docNo={docNoForPage(p.page)}
                  active={!!activeDoc && p.page >= activeDoc.start && p.page <= activeDoc.end}
                />
              ))}
            </div>
          </Region>
        </Col>
        <Col xs={24} xl={14}>
          <Region title={`Documents Found in This Booklet (${docs.length})`}>
            <Table
              size="small"
              rowKey="id"
              pagination={false}
              scroll={{ y: 560 }}
              dataSource={docs}
              onRow={(record) => ({
                onClick: () => setActiveId(record.id),
                style: { cursor: 'pointer', background: record.id === activeId ? '#e6f4ff' : undefined },
              })}
              columns={[
                { title: '#', width: 48, render: (_, __, i) => i + 1 },
                { title: 'Pages', dataIndex: 'pages', width: 76 },
                { title: 'Document', dataIndex: 'title' },
                {
                  title: 'Check',
                  dataIndex: 'confidence',
                  width: 140,
                  render: (c) => (
                    <Tag color={c >= 0.85 ? 'success' : 'warning'}>
                      {c >= 0.85 ? 'Ready' : 'Please check'} · {Math.round(c * 100)}%
                    </Tag>
                  ),
                },
                {
                  title: 'Actions',
                  width: 190,
                  render: (_, d, i) => (
                    <Space size={0}>
                      <Button type="link" size="small" disabled={i >= docs.length - 1 || !!confirmed} onClick={(e) => { e.stopPropagation(); combineWithNext(i); }}>
                        Combine with next
                      </Button>
                      <Button type="link" size="small" disabled={d.end <= d.start || !!confirmed} onClick={(e) => { e.stopPropagation(); splitPages(i); }}>
                        Split pages
                      </Button>
                    </Space>
                  ),
                },
              ]}
            />
          </Region>
        </Col>
      </Row>

      <Region title="Confirm and File">
        {confirmed ? (
          <Space direction="vertical" size={12} style={{ width: '100%' }}>
            <Result
              status="success"
              title={`${confirmed.docs_committed || docs.length} documents created for ${EMPLOYEE}`}
              subTitle={confirmed.summary_message}
              extra={[
                archiveLink(loom, 'intake/paper-files') && (
                  <Button key="open" type="primary" icon={<ExportOutlined />} href={archiveLink(loom, 'intake/paper-files')} target="_blank">
                    Open in SmartDocs
                  </Button>
                ),
                <Button key="again" onClick={reviewAgain}>
                  Review the booklet again
                </Button>,
              ]}
            />
            <Collapse
              size="small"
              items={[{ key: 'tech', label: 'Technical response (for IT)', children: <CodeBlock>{JSON.stringify(confirmed, null, 2)}</CodeBlock> }]}
            />
          </Space>
        ) : (
          <Space direction="vertical" size={12} style={{ width: '100%' }}>
            <Alert
              type="info"
              showIcon
              message="Nothing is added to the employee's official file until you confirm."
              description={
                needsCheck
                  ? `${needsCheck} document${needsCheck > 1 ? 's are' : ' is'} marked “Please check”. Click a row to highlight its pages on the left.`
                  : 'All proposed documents look right. Click a row to highlight its pages on the left.'
              }
            />
            <Button type="primary" size="large" icon={<CheckCircleOutlined />} loading={busy} onClick={confirm}>
              Confirm & create {docs.length} documents in SmartDocs
            </Button>
          </Space>
        )}
      </Region>
    </Page>
  );
}
