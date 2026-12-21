"""Generate illustrative sample datasets for GenScene testing.

IMPORTANT:
All Project63 company details in these generated files are strictly illustrative
test fixtures as requested, and are NOT verified business claims.
"""
from pathlib import Path
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment
from docx import Document
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle
from reportlab.lib import colors

SAMPLES_DIR = Path(__file__).resolve().parent


def generate_project63_excel() -> Path:
    wb = Workbook()

    # Sheet 1: Company Profile
    ws1 = wb.active
    ws1.title = "Company Profile"
    ws1.append(["Field", "Value", "Verification Status"])
    profile_rows = [
        ["Company Name", "Project63", "Provided in brief"],
        ["Industry", "Information Technology and Software Services", "Provided in brief"],
        ["Tagline", "Build. Automate. Transform.", "Provided in brief"],
        ["Video Title", "Introducing Project63 – Technology That Moves Businesses Forward", "Provided in brief"],
        ["Video Type", "Professional Corporate Company Overview", "Provided in brief"],
        ["Target Audience", "Business owners, startups, enterprises, technology professionals and potential clients", "Provided in brief"],
        ["Target Duration", "Approximately 2 minutes", "Provided in brief"],
        ["Preferred Tone", "Formal, professional, confident and informative", "Provided in brief"],
        ["Preferred Aspect Ratio", "16:9 (1920x1080)", "Provided in brief"],
        ["Voice Preference", "Professional English narrator, neutral Indian or international accent", "Provided in brief"],
        ["Overview", "Illustrative IT and software services organization helping businesses modernize operations through software engineering, cloud automation, AI/data solutions, consulting, and ongoing support.", "Illustrative - confirm before external release"],
        ["Important Notice", "All service details, metrics, and delivery steps in this test workbook are illustrative sample content and must not be presented as verified Project63 claims without confirmation.", "Disclosure"],
    ]
    for r in profile_rows:
        ws1.append(r)

    # Sheet 2: Service Portfolio
    ws2 = wb.create_sheet("Service Portfolio")
    ws2.append(["Service ID", "Service Area", "Description (Illustrative)", "Key Capabilities", "Target Outcome"])
    services = [
        ["SVC-01", "Custom Software Development", "End-to-end web, mobile, and enterprise software tailored to business workflows.", "Web apps, APIs, microservices, legacy modernization", "Scalable digital products aligned with business needs"],
        ["SVC-02", "Cloud & DevOps", "Cloud architecture, CI/CD automation, containerization, and infrastructure reliability.", "AWS/Azure/GCP, Docker, Kubernetes, CI/CD pipelines", "Faster releases and resilient infrastructure"],
        ["SVC-03", "AI & Data Solutions", "Practical analytics, workflow automation, and AI-assisted business intelligence.", "Data pipelines, dashboards, LLM automation, predictive models", "Data-driven decisions and reduced manual effort"],
        ["SVC-04", "IT Consulting", "Technology roadmapping, architecture reviews, and digital transformation advisory.", "Discovery audits, system architecture, modernization strategy", "Clear technical direction and reduced delivery risk"],
        ["SVC-05", "Application Support", "Ongoing maintenance, monitoring, performance optimization, and incident response.", "Monitoring, bug fixes, SLA-aligned maintenance, upgrades", "Stable operations and long-term platform reliability"],
    ]
    for s in services:
        ws2.append(s)

    # Sheet 3: Delivery Workflow
    ws3 = wb.create_sheet("Delivery Workflow")
    ws3.append(["Stage", "Phase Name", "Core Activities", "Deliverable"])
    workflow = [
        [1, "Discovery & Alignment", "Understand business goals, stakeholders, constraints, and success criteria.", "Discovery Brief & Scope"],
        [2, "Architecture & Design", "Define technical architecture, data models, security posture, and UI/UX.", "Solution Blueprint"],
        [3, "Agile Engineering", "Iterative sprint-based development with continuous integration and code reviews.", "Working Increments"],
        [4, "Quality Assurance", "Automated testing, security checks, performance validation, and UAT.", "Verified Release Candidate"],
        [5, "Deployment & Automation", "Zero-downtime rollout, observability setup, and infrastructure automation.", "Production Deployment"],
        [6, "Support & Optimization", "Proactive monitoring, iterative enhancements, and technical enablement.", "Ongoing Operations Report"],
    ]
    for w in workflow:
        ws3.append(w)

    # Sheet 4: Illustrative Focus Areas
    ws4 = wb.create_sheet("Business Challenges")
    ws4.append(["Challenge", "Common Impact", "How Structured Technology Helps"])
    challenges = [
        ["Disconnected Legacy Tools", "Manual handoffs and data silos slow decisions.", "Custom integration and unified platforms."],
        ["Slow Manual Releases", "Delayed updates and higher regression risk.", "Automated CI/CD and cloud infrastructure."],
        ["Underused Operational Data", "Leaders lack timely visibility into KPIs.", "Structured data pipelines and AI-assisted reporting."],
        ["Rising Support Overhead", "Unplanned downtime disrupts customers.", "Proactive monitoring and structured application support."],
    ]
    for c in challenges:
        ws4.append(c)

    # Sheet 5: Why Choose (Illustrative Principles)
    ws5 = wb.create_sheet("Value Principles")
    ws5.append(["Pillar", "Principle (Illustrative)", "Client Value"])
    pillars = [
        ["Business-First Engineering", "Align technology decisions with measurable operational objectives.", "Reduced wasted engineering effort"],
        ["Security & Reliability", "Design with maintainability, validation, and operational resilience from day one.", "Lower long-term risk"],
        ["Transparent Collaboration", "Milestone-driven communication across discovery, build, and launch.", "Predictable delivery expectations"],
        ["Scalable Foundations", "Build modular platforms that grow smoothly with business demand.", "Future-ready architecture"],
    ]
    for p in pillars:
        ws5.append(p)

    # Style headers
    header_fill = PatternFill(start_color="1E2440", end_color="1E2440", fill_type="solid")
    header_font = Font(color="FFFFFF", bold=True)
    for ws in wb.worksheets:
        for cell in ws[1]:
            cell.fill = header_fill
            cell.font = header_font
            cell.alignment = Alignment(horizontal="left", vertical="center")
        for col in ws.columns:
            max_len = max((len(str(c.value or "")) for c in col), default=12)
            ws.column_dimensions[col[0].column_letter].width = min(max(max_len + 4, 16), 56)

    out = SAMPLES_DIR / "project63_company_dataset.xlsx"
    wb.save(out)
    return out


def generate_sample_sop_docx() -> Path:
    doc = Document()
    doc.add_heading("SOP-014: Production Release & Rollback Procedure", level=0)
    doc.add_paragraph("Objective: Standardize safe, repeatable deployment of web applications to production environments with verified rollback readiness.")
    doc.add_paragraph("Scope: Applies to all engineering, DevOps, and QA personnel involved in scheduled or emergency production releases.")

    doc.add_heading("Prerequisites", level=1)
    for item in [
        "All pull requests approved by at least two peer reviewers.",
        "CI pipeline passed 100% of unit, integration, and security scans.",
        "Release notes and change ticket created and approved by the Release Manager.",
        "Database backup snapshot verified within the last 24 hours.",
    ]:
        doc.add_paragraph(item, style="List Bullet")

    doc.add_heading("Required Tools", level=1)
    for item in [
        "Git repository and CI/CD runner",
        "Container registry and orchestration console",
        "Application monitoring and log aggregation dashboard",
        "Incident communication channel",
    ]:
        doc.add_paragraph(item, style="List Bullet")

    doc.add_heading("Step-by-Step Procedure", level=1)
    steps = [
        "Step 1: Confirm change window start and post deployment notice in the release channel.",
        "Step 2: Tag the verified commit and build the immutable production container image.",
        "Step 3: Deploy the release candidate to staging and run automated smoke tests.",
        "Step 4: Execute backward-compatible database migrations before shifting application traffic.",
        "Step 5: Roll out to production using canary traffic shifting (10% -> 50% -> 100%).",
        "Step 6: Monitor error rates, latency, and CPU/memory metrics for 15 minutes.",
        "Step 7: If error rate exceeds 1% or critical checks fail, immediately trigger rollback to the prior image tag.",
        "Step 8: Record release completion, timestamp, and any anomalies in the change log.",
    ]
    for s in steps:
        doc.add_paragraph(s, style="List Number")

    doc.add_heading("Warnings", level=1)
    doc.add_paragraph("WARNING: Never run destructive schema drops during peak traffic windows. Always verify rollback scripts in staging before production execution.")

    doc.add_heading("Responsibilities", level=1)
    table = doc.add_table(rows=4, cols=2)
    table.style = "Table Grid"
    rows = [
        ("Role", "Responsibility"),
        ("Release Manager", "Approves deployment window and go/no-go decision."),
        ("DevOps Engineer", "Executes deployment pipeline, traffic shift, and rollback if needed."),
        ("QA Lead", "Validates post-deployment smoke tests and sign-off."),
    ]
    for i, (r, resp) in enumerate(rows):
        table.cell(i, 0).text = r
        table.cell(i, 1).text = resp

    doc.add_heading("Final Checklist", level=1)
    for c in [
        "All smoke tests passed in production.",
        "Error rate remains below threshold (< 1%).",
        "Release notes published and ticket closed.",
        "Stakeholders notified of completion.",
    ]:
        doc.add_paragraph(f"[ ] {c}")

    out = SAMPLES_DIR / "sample_sop.docx"
    doc.save(out)
    return out


def generate_sample_pdf() -> Path:
    out = SAMPLES_DIR / "sample_overview.pdf"
    doc = SimpleDocTemplate(str(out), pagesize=letter)
    styles = getSampleStyleSheet()
    story = [
        Paragraph("Cloud Modernization Executive Briefing", styles["Title"]),
        Spacer(1, 12),
        Paragraph("Executive Summary", styles["Heading2"]),
        Paragraph(
            "This illustrative briefing outlines key principles for moving legacy monolithic applications "
            "to modular cloud-native architectures. Organizations prioritize phased migration, automated testing, "
            "observability, and clear security boundaries to reduce operational disruption.",
            styles["BodyText"],
        ),
        Spacer(1, 12),
        Paragraph("Core Migration Phases", styles["Heading2"]),
        Table(
            [
                ["Phase", "Focus", "Primary Output"],
                ["1. Assessment", "Inventory systems and dependencies", "Migration Readiness Report"],
                ["2. Foundation", "Configure IAM, networking, and CI/CD", "Landing Zone Blueprint"],
                ["3. Pilot Migration", "Move one low-risk workload first", "Validated Runbook"],
                ["4. Full Rollout", "Migrate prioritized waves with monitoring", "Production Platform"],
            ],
            style=TableStyle([
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#1E2440")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.grey),
                ("PADDING", (0, 0), (-1, -1), 6),
            ]),
        ),
        Spacer(1, 12),
        Paragraph("Key Takeaways", styles["Heading2"]),
        Paragraph("1. Start with business-aligned prioritization rather than lift-and-shift alone.", styles["BodyText"]),
        Paragraph("2. Automate testing and deployment pipelines before scaling migration waves.", styles["BodyText"]),
        Paragraph("3. Track reliability, security, and cost metrics continuously after launch.", styles["BodyText"]),
    ]
    doc.build(story)
    return out


if __name__ == "__main__":
    p1 = generate_project63_excel()
    p2 = generate_sample_sop_docx()
    p3 = generate_sample_pdf()
    print("Generated:", p1, p2, p3)
