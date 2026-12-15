const PDFDocument = require('pdfkit');

function collectPdfBuffer(buildFn, docOptions = {}) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      bufferPages: true,
      margins: { top: 56, bottom: 56, left: 54, right: 54 },
      ...docOptions,
    });
    const chunks = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    try {
      buildFn(doc);
      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}

function addSectionHeading(doc, numberLabel, title) {
  if (doc.y > doc.page.height - 140) {
    doc.addPage();
  }
  doc.moveDown(0.7);
  doc
    .font('Helvetica-Bold')
    .fontSize(13)
    .fillColor('#1e3a8a')
    .text(`${numberLabel}. ${title}`);
  doc
    .moveTo(doc.page.margins.left, doc.y + 2)
    .lineTo(doc.page.width - doc.page.margins.right, doc.y + 2)
    .strokeColor('#bfdbfe')
    .lineWidth(1)
    .stroke();
  doc.moveDown(0.45);
}

function addBodyText(doc, text) {
  const clean = String(text || '').trim();
  if (!clean) return;
  doc.font('Helvetica').fontSize(10.5).fillColor('#1e293b').text(clean, {
    align: 'left',
    lineGap: 3,
  });
  doc.moveDown(0.3);
}

function addBulletList(doc, items) {
  for (const item of items || []) {
    if (doc.y > doc.page.height - 80) {
      doc.addPage();
    }
    doc
      .font('Helvetica')
      .fontSize(10.5)
      .fillColor('#1e293b')
      .text(`•  ${item}`, { indent: 10, lineGap: 3 });
  }
  doc.moveDown(0.3);
}

function addCodeBlock(doc, codeText) {
  const clean = String(codeText || '').trim();
  if (!clean) return;
  const maxWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
  const textHeight = doc.font('Courier').fontSize(9.5).heightOfString(clean, {
    width: maxWidth - 20,
    lineGap: 2,
  });
  const boxHeight = textHeight + 18;

  if (doc.y + boxHeight > doc.page.height - 70) {
    doc.addPage();
  }

  const startX = doc.page.margins.left;
  const startY = doc.y;
  doc
    .save()
    .rect(startX, startY, maxWidth, boxHeight)
    .fillColor('#f1f5f9')
    .fill()
    .rect(startX, startY, 4, boxHeight)
    .fillColor('#2563eb')
    .fill()
    .restore();

  doc
    .font('Courier')
    .fontSize(9.5)
    .fillColor('#0f172a')
    .text(clean, startX + 12, startY + 9, {
      width: maxWidth - 20,
      lineGap: 2,
    });

  doc.y = startY + boxHeight + 10;
}

function stampPageNumbers(doc, footerLeft) {
  const range = doc.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i += 1) {
    doc.switchToPage(i);
    const prevBottom = doc.page.margins.bottom;
    doc.page.margins.bottom = 0;

    const bottomY = doc.page.height - 34;
    const pageLabel = `Page ${i + 1} of ${range.count}`;

    doc.font('Helvetica').fontSize(8.5).fillColor('#64748b');
    doc.text(footerLeft, doc.page.margins.left, bottomY, { lineBreak: false });

    const labelWidth = doc.widthOfString(pageLabel);
    const rightX = doc.page.width - doc.page.margins.right - labelWidth;
    doc.text(pageLabel, rightX, bottomY, { lineBreak: false });

    doc.page.margins.bottom = prevBottom;
  }
}

/**
 * Generates a formatted multi-page PDF study guide containing all 11 required sections.
 */
async function generateModulePdfBuffer({ course, module, topics, material }) {
  return collectPdfBuffer((doc) => {
    const pageWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;

    // Header Banner
    doc
      .save()
      .rect(doc.page.margins.left, doc.y, pageWidth, 68)
      .fillColor('#1e3a8a')
      .fill()
      .restore();

    const bannerTop = doc.y;
    doc
      .font('Helvetica-Bold')
      .fontSize(9.5)
      .fillColor('#bfdbfe')
      .text(
        `FREECOURSE HUB  •  ${String(course.course_name).toUpperCase()}  •  WEEK ${module.week_number} / MODULE ${module.module_number}`,
        doc.page.margins.left + 16,
        bannerTop + 14,
        { width: pageWidth - 32 }
      );

    doc
      .font('Helvetica-Bold')
      .fontSize(17)
      .fillColor('#ffffff')
      .text(module.title, doc.page.margins.left + 16, bannerTop + 32, {
        width: pageWidth - 32,
      });

    doc.y = bannerTop + 82;

    if (topics && topics.length > 0) {
      doc
        .font('Helvetica-Bold')
        .fontSize(9.5)
        .fillColor('#475569')
        .text(`Topics Covered: ${topics.map((t) => t.topic_title).join('  |  ')}`);
      doc.moveDown(0.5);
    }

    // All 11 required sections
    addSectionHeading(doc, '1', 'Module Title & Overview');
    addBodyText(doc, `${module.title}\n\n${module.description}`);

    addSectionHeading(doc, '2', 'Introduction');
    addBodyText(doc, material.introduction);

    addSectionHeading(doc, '3', 'Learning Objectives');
    addBulletList(doc, module.learning_objectives);

    addSectionHeading(doc, '4', 'Detailed Theory');
    addBodyText(doc, material.theory_explanation);

    addSectionHeading(doc, '5', 'Programming Syntax');
    addCodeBlock(doc, material.programming_syntax || 'Conceptual module — apply structured guidelines shown below.');

    addSectionHeading(doc, '6', 'Syntax Explanations');
    addBodyText(doc, material.syntax_explanation);

    addSectionHeading(doc, '7', 'Practical Examples');
    addBodyText(doc, material.practical_examples);

    addSectionHeading(doc, '8', 'Sample Program');
    addCodeBlock(doc, material.sample_program);

    addSectionHeading(doc, '9', 'Expected Output');
    addCodeBlock(doc, material.expected_output);

    addSectionHeading(doc, '10', 'Practice Exercises');
    addBodyText(doc, material.practice_exercises);

    addSectionHeading(doc, '11', 'Module Summary');
    addBodyText(doc, material.module_summary);

    if (material.real_world_applications) {
      addBodyText(doc, `Real-World Applications: ${material.real_world_applications}`);
    }

    stampPageNumbers(doc, `FreeCourseHub Study Guide • ${course.course_name}`);
  });
}

function formatReadableDate(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
}

/**
 * Generates an official landscape PDF Certificate of Completion.
 */
async function generateCertificatePdfBuffer(cert) {
  return collectPdfBuffer(
    (doc) => {
      const w = doc.page.width;
      const h = doc.page.height;

      // Clean ivory/white canvas with navy & gold double border
      doc.save().rect(0, 0, w, h).fillColor('#f8fafc').fill().restore();
      doc.save().rect(24, 24, w - 48, h - 48).lineWidth(3).strokeColor('#1e3a8a').stroke().restore();
      doc.save().rect(34, 34, w - 68, h - 68).lineWidth(1).strokeColor('#d97706').stroke().restore();

      // Top Header Crest
      doc
        .font('Helvetica-Bold')
        .fontSize(13)
        .fillColor('#1d4ed8')
        .text('FREECOURSEHUB', 0, 62, { align: 'center', width: w });

      doc
        .font('Helvetica-Bold')
        .fontSize(28)
        .fillColor('#0f172a')
        .text('CERTIFICATE OF COMPLETION', 0, 88, { align: 'center', width: w });

      doc
        .moveTo(w / 2 - 140, 128)
        .lineTo(w / 2 + 140, 128)
        .lineWidth(1.5)
        .strokeColor('#d97706')
        .stroke();

      doc
        .font('Helvetica')
        .fontSize(13)
        .fillColor('#475569')
        .text('This is proudly presented to', 0, 148, { align: 'center', width: w });

      // Student Name
      doc
        .font('Helvetica-Bold')
        .fontSize(30)
        .fillColor('#1e3a8a')
        .text(cert.student_name, 60, 178, { align: 'center', width: w - 120 });

      doc
        .font('Helvetica')
        .fontSize(13)
        .fillColor('#475569')
        .text('for successfully completing all modules, weekly assessments, assignments, and the final exam for', 60, 224, {
          align: 'center',
          width: w - 120,
        });

      // Course Name
      doc
        .font('Helvetica-Bold')
        .fontSize(22)
        .fillColor('#0f172a')
        .text(cert.course_name, 60, 256, { align: 'center', width: w - 120 });

      // Course & Score Metadata Box
      const boxX = 80;
      const boxY = 305;
      const boxW = w - 160;
      const boxH = 122;

      doc
        .save()
        .roundedRect(boxX, boxY, boxW, boxH, 8)
        .fillColor('#eff6ff')
        .fill()
        .lineWidth(1)
        .strokeColor('#bfdbfe')
        .stroke()
        .restore();

      const col1X = boxX + 26;
      const col2X = boxX + boxW / 2 + 16;

      doc.font('Helvetica-Bold').fontSize(10.5).fillColor('#1e3a8a');
      doc.text(`Course Duration: ${cert.course_duration}`, col1X, boxY + 20);
      doc.text(`Course Start Date: ${formatReadableDate(cert.course_start_date)}`, col1X, boxY + 46);
      doc.text(`Completion Date: ${formatReadableDate(cert.course_completion_date)}`, col1X, boxY + 72);

      doc.text(
        `Final Assessment Score: ${cert.final_percentage}% (${cert.final_score} / ${cert.final_total_marks} marks)`,
        col2X,
        boxY + 20
      );
      doc.text(`Certificate ID: ${cert.certificate_code}`, col2X, boxY + 46);
      doc.text(`Issue Date: ${formatReadableDate(cert.issued_at)}`, col2X, boxY + 72);

      // Signature & Verification Footer
      doc
        .moveTo(110, h - 98)
        .lineTo(290, h - 98)
        .lineWidth(1)
        .strokeColor('#64748b')
        .stroke();
      doc
        .font('Helvetica-Bold')
        .fontSize(10)
        .fillColor('#0f172a')
        .text('FreeCourseHub Academic Board', 110, h - 90, { width: 180, align: 'center', lineBreak: false });

      doc
        .font('Helvetica')
        .fontSize(9.5)
        .fillColor('#475569')
        .text(
          `Verified by FreeCourseHub  •  Certificate ID: ${cert.certificate_code}`,
          w - 360,
          h - 90,
          { width: 270, align: 'right', lineBreak: false }
        );
    },
    { size: 'A4', layout: 'landscape', margins: { top: 24, bottom: 24, left: 24, right: 24 } }
  );
}

module.exports = {
  generateModulePdfBuffer,
  generateCertificatePdfBuffer,
};
