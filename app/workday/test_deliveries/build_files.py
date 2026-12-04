"""Regenerate the synthetic PDFs used by the Workday test deliveries.

Only needed when a test document changes. Requires reportlab (not a runtime
dependency) and a TrueType font with Traditional Chinese glyphs, embedded as
a subset so every PDF viewer renders it:
  pip install reportlab && python -m app.workday.test_deliveries.build_files
The real sample contracts, tax form and Word report under app/samples/ are
referenced directly by deliveries.json and are not regenerated here.
"""
from pathlib import Path

from reportlab.lib.pagesizes import A4
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas

OUT = Path(__file__).parent / "files"
FONT = "HuataiCJK"
FONT_FILES = ("/Library/Fonts/Arial Unicode.ttf", "/System/Library/Fonts/Supplemental/Arial Unicode.ttf")

DOCUMENTS = {
    "張詠欣_2025年度績效評核.pdf": (
        "HTHK-HR-PA-2025-1108",
        "2025年度績效評核 | 2025 PERFORMANCE APPRAISAL",
        [
            "員工 Employee: 張詠欣 CHEUNG Wing Yan (HTHK-1108)",
            "部門 Department: 人力資源部 Human Resources · HR Officer",
            "評核期間 Review period: 1 January 2025 – 31 December 2025",
            "整體評級 Overall rating: 3 – Meets expectations 達到預期",
            "主要成果 Key results: onboarding of 46 campus hires; Workday document intake owner.",
            "花紅建議 Bonus recommendation: in line with department pool.",
            "評核人 Reviewer: Head of Human Resources",
        ],
    ),
    "吳志偉_錄用通知書_2026.pdf": (
        "HTHK-HR-OL-2026-1202",
        "錄用通知書 | OFFER OF EMPLOYMENT",
        [
            "致 To: 吳志偉 NG Chi Wai (HTHK-1202)",
            "職位 Position: Analyst, Corporate Finance 投資銀行 (IB)",
            "生效日期 Start date: 1 August 2024 · 試用期 Probation: 6 months",
            "月薪 Monthly salary: HK$38,000 · 強積金 MPF: statutory 5%",
            "本通知書須於七天內簽回 Please sign and return within 7 days.",
            "人力資源部 Human Resources Department",
        ],
    ),
    "UNKNOWN_無員工編號_異常檔.pdf": (
        "HTHK-HR-CPT-2026-0001",
        "持續專業培訓紀錄 | CPT TRAINING RECORD 2026",
        [
            "學員 Participant: 陳大文 CHAN Tai Man · Investment Banking Division",
            "課程 Course: SFC Continuous Professional Training – Market Conduct (3 hours)",
            "完成日期 Completed: 18 November 2026",
            "證書編號 Certificate: CPT-2026-11-0418",
            "Note: the Workday export for this file did not include an employee ID.",
        ],
    ),
    "李嘉豪_香港身份證副本.pdf": (
        "HTHK-HR-ID-2026-1044",
        "香港身份證副本 | HKID CARD COPY",
        [
            "姓名 Name: 李嘉豪 LEE Ka Ho",
            "員工編號 Employee ID: HTHK-1044 · 合規部 Compliance",
            "身份證號碼 HKID No.: Z12••••(•) (masked under PDPO)",
            "核證 Certified true copy by HR on 2 December 2026",
        ],
    ),
    "何文傑_工作簽證申請_2026.pdf": (
        "HTHK-HR-VISA-2026-1501",
        "工作簽證申請表 | EMPLOYMENT VISA APPLICATION",
        [
            "申請人 Applicant: 何文傑 HO Man Kit (HTHK-1501)",
            "部門 Department: 資訊科技部 Information Technology · Systems Analyst",
            "簽證類別 Visa category: General Employment Policy (GEP) extension",
            "提交入境處日期 Submitted to ImmD: 28 November 2026",
        ],
    ),
    "麥志強_薪酬調整通知_2026.pdf": (
        "HTHK-HR-CL-2026-0707",
        "薪酬調整通知 | SALARY ADJUSTMENT LETTER",
        [
            "致 To: 麥志強 MAK Chi Keung (HTHK-0707)",
            "部門 Department: 營運及交收部 Operations & Settlement",
            "調整生效 Effective: 1 January 2027 · 調整幅度 Adjustment: 3.5%",
            "年度花紅 Annual Bonus: paid with December 2026 payroll",
        ],
    ),
    "曾佩珊_花紅通知函_2026.pdf": (
        "HTHK-HR-BN-2026-0902",
        "花紅通知函 | BONUS NOTIFICATION",
        [
            "致 To: 曾佩珊 TSANG Pui Shan (HTHK-0902)",
            "部門 Department: 資產管理部 Asset Management",
            "2026年度花紅 2026 Bonus: payable on 31 January 2027",
        ],
    ),
    "林凱恩_IR56B薪酬申報表_2026.pdf": (
        "HTHK-FIN-IR56B-2026-1315",
        "僱主填報的薪酬及退休金報稅表 | IR56B 2025/26",
        [
            "僱員 Employee: 林凱恩 LAM Hoi Yan (HTHK-1315) · 財務部 Finance",
            "受僱期間 Period: 1 April 2025 – 31 March 2026",
            "薪金 Salary: HK$1,104,000 · 花紅 Bonus: HK$165,600",
            "根據《稅務條例》第52(2)條填報 Filed under s.52(2) Inland Revenue Ordinance",
        ],
    ),
    "scan_0412.pdf": (
        "HTHK-HR-EC-2026-0902",
        "緊急聯絡人申報表 | EMERGENCY CONTACT FORM",
        [
            "員工 Employee: 曾佩珊 TSANG Pui Shan (HTHK-0902) · Asset Management",
            "緊急聯絡人 Contact: 曾志明 (父親 Father) · +852 9xxx xxxx",
            "申報日期 Declared: 3 December 2026",
        ],
    ),
}


def _write(name: str, ref: str, title: str, lines: list[str]) -> None:
    path = OUT / name
    c = canvas.Canvas(str(path), pagesize=A4, invariant=1)
    width, height = A4
    c.setTitle(name.rsplit(".", 1)[0])
    c.setFont(FONT, 15)
    c.drawString(48, height - 64, "華泰金融控股(香港)有限公司")
    c.setFont(FONT, 9)
    c.drawString(48, height - 80, "HUATAI FINANCIAL HOLDINGS (HONG KONG) LIMITED")
    c.drawString(48, height - 93, "69/F, The Center, 99 Queen's Road Central, Hong Kong | 香港皇后大道中99號中環中心69樓")
    c.line(48, height - 102, width - 48, height - 102)
    c.drawString(48, height - 120, f"Doc Ref: {ref}    CONFIDENTIAL · HR PERSONAL DATA (PDPO)")
    c.setFont(FONT, 13)
    c.drawString(48, height - 150, title)
    c.setFont(FONT, 10.5)
    y = height - 182
    for line in lines:
        c.drawString(48, y, line)
        y -= 20
    c.setFont(FONT, 8)
    c.drawString(48, 48, "Huatai SmartDocs demonstration document · fictional person and data")
    c.showPage()
    c.save()


def main() -> None:
    font_file = next((f for f in FONT_FILES if Path(f).exists()), None)
    if font_file is None:
        raise SystemExit(f"No CJK TrueType font found; tried {FONT_FILES}")
    pdfmetrics.registerFont(TTFont(FONT, font_file))
    OUT.mkdir(parents=True, exist_ok=True)
    for name, (ref, title, lines) in DOCUMENTS.items():
        _write(name, ref, title, lines)
        print("wrote", name)


if __name__ == "__main__":
    main()
