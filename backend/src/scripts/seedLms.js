require('../config/env');
const { getSupabaseClient } = require('../config/supabase');
const { buildDomainModuleContent } = require('../data/domainKnowledge');
const { generateModulePdfBuffer } = require('../services/pdfService');
const { BUCKETS, uploadBuffer, ensurePrivateBuckets } = require('../services/storageService');

/**
 * Populates Task 5 LMS modules, topics, weekly schedules, learning materials,
 * module PDFs in private Supabase Storage, module/weekly/final assessments,
 * and weekly assignments for every course without deleting existing courses.
 */
async function seedLmsData({ uploadPdfs = true } = {}) {
  const supabase = getSupabaseClient();
  if (uploadPdfs) {
    await ensurePrivateBuckets();
  }

  const { data: courses, error: cErr } = await supabase
    .from('courses')
    .select('id, course_name, domain, description, duration_weeks')
    .order('created_at', { ascending: true });

  if (cErr) throw cErr;

  let totalModules = 0;
  let totalQuestions = 0;
  let totalAssignments = 0;
  let totalPdfs = 0;

  for (const course of courses) {
    const { data: weeks, error: wErr } = await supabase
      .from('course_weeks')
      .select('id, week_number, week_title')
      .eq('course_id', course.id)
      .order('week_number', { ascending: true });

    if (wErr) throw wErr;

    const weekIds = weeks.map((w) => w.id);
    const { data: topics, error: tErr } = await supabase
      .from('course_topics')
      .select('id, week_id, topic_title, topic_order')
      .in('week_id', weekIds)
      .order('topic_order', { ascending: true });

    if (tErr) throw tErr;

    const topicsByWeek = new Map();
    for (const t of topics || []) {
      if (!topicsByWeek.has(t.week_id)) topicsByWeek.set(t.week_id, []);
      topicsByWeek.get(t.week_id).push(t);
    }

    // Check if modules already exist for this course
    const { data: existingMods } = await supabase
      .from('course_modules')
      .select('id')
      .eq('course_id', course.id);

    if (existingMods && existingMods.length > 0) {
      continue;
    }

    let moduleCounter = 0;
    const courseFinalQuestions = [];

    for (const week of weeks) {
      const weekTopics = topicsByWeek.get(week.id) || [];

      // 1. Weekly learning schedule
      await supabase.from('weekly_learning_schedules').upsert(
        {
          course_id: course.id,
          week_id: week.id,
          week_number: week.week_number,
          schedule_summary: `Week ${week.week_number}: Complete 2 guided modules on "${week.week_title}", pass both module checks, submit the weekly assignment, and pass the Week ${week.week_number} Assessment.`,
          estimated_hours: 6,
        },
        { onConflict: 'course_id,week_number' }
      );

      // Split week topics across 2 comprehensive modules per week
      const splitIndex = Math.max(1, Math.ceil(weekTopics.length / 2));
      const slices = [
        weekTopics.slice(0, splitIndex),
        weekTopics.slice(splitIndex).length > 0 ? weekTopics.slice(splitIndex) : weekTopics,
      ];

      const weekQuestions = [];
      let firstModuleIdOfWeek = null;

      for (let mIdx = 0; mIdx < slices.length; mIdx += 1) {
        moduleCounter += 1;
        const generated = buildDomainModuleContent({
          course,
          week,
          topics: slices[mIdx],
          moduleIndex: moduleCounter - 1,
          moduleInWeek: mIdx + 1,
        });

        const { data: modRow, error: mErr } = await supabase
          .from('course_modules')
          .insert([
            {
              course_id: course.id,
              week_id: week.id,
              week_number: week.week_number,
              module_number: moduleCounter,
              title: generated.title,
              description: generated.description,
              learning_objectives: generated.learning_objectives,
              pass_percentage: 60,
            },
          ])
          .select('*')
          .single();

        if (mErr) throw mErr;
        if (!firstModuleIdOfWeek) firstModuleIdOfWeek = modRow.id;
        totalModules += 1;

        // Module topics
        if (generated.topics_covered.length > 0) {
          await supabase.from('module_topics').insert(
            generated.topics_covered.map((topicTitle, idx) => ({
              module_id: modRow.id,
              topic_title: topicTitle,
              topic_order: idx + 1,
            }))
          );
        }

        // Generate & upload PDF to private Supabase Storage
        let pdfPath = `${course.id}/module-${modRow.module_number}.pdf`;
        if (uploadPdfs) {
          const pdfBuf = await generateModulePdfBuffer({
            course,
            module: modRow,
            topics: generated.topics_covered.map((tt, idx) => ({ topic_title: tt, topic_order: idx + 1 })),
            material: generated.material,
          });
          await uploadBuffer(BUCKETS.STUDY_MATERIALS, pdfPath, pdfBuf, 'application/pdf');
          totalPdfs += 1;
        }

        // Learning material record
        const { error: lmErr } = await supabase.from('learning_materials').insert([
          {
            course_id: course.id,
            module_id: modRow.id,
            ...generated.material,
            pdf_bucket: BUCKETS.STUDY_MATERIALS,
            pdf_path: pdfPath,
          },
        ]);
        if (lmErr) throw lmErr;

        // 5 Module Assessment Questions
        const modQuestionsPayload = generated.questions.map((q) => ({
          course_id: course.id,
          module_id: modRow.id,
          week_id: week.id,
          assessment_type: 'module',
          ...q,
        }));
        const { error: qErr } = await supabase.from('assessment_questions').insert(modQuestionsPayload);
        if (qErr) throw qErr;
        totalQuestions += modQuestionsPayload.length;

        // Contribute questions to weekly & final assessment pools
        for (const q of generated.questions) {
          weekQuestions.push(q);
          courseFinalQuestions.push({
            ...q,
            week_id: week.id,
          });
        }
      }

      // 2. Weekly Assessment (5 questions for this week)
      const selectedWeekQuestions = weekQuestions.slice(0, 5).map((q, idx) => ({
        course_id: course.id,
        module_id: null,
        week_id: week.id,
        assessment_type: 'weekly',
        question_text: q.question_text,
        option_a: q.option_a,
        option_b: q.option_b,
        option_c: q.option_c,
        option_d: q.option_d,
        correct_option: q.correct_option,
        explanation: q.explanation,
        question_order: idx + 1,
      }));

      await supabase.from('weekly_assessments').upsert(
        {
          course_id: course.id,
          week_id: week.id,
          week_number: week.week_number,
          title: `Week ${week.week_number} Assessment: ${week.week_title}`,
          total_questions: selectedWeekQuestions.length,
          pass_percentage: 60,
        },
        { onConflict: 'week_id' }
      );

      if (selectedWeekQuestions.length > 0) {
        const { error: wqErr } = await supabase.from('assessment_questions').insert(selectedWeekQuestions);
        if (wqErr) throw wqErr;
        totalQuestions += selectedWeekQuestions.length;
      }

      // 3. Weekly Assignment
      const { error: aErr } = await supabase.from('assignments').upsert(
        {
          course_id: course.id,
          week_id: week.id,
          module_id: firstModuleIdOfWeek,
          week_number: week.week_number,
          title: `Week ${week.week_number} Assignment: ${week.week_title}`,
          instructions: `Apply the concepts from Week ${week.week_number} (${week.week_title}) in ${course.course_name}. Explain your solution clearly or upload your code/notes file (PDF, TXT, MD, JS, PY, HTML, or ZIP). Include at least one concrete example and expected outcome.`,
          due_days_after_enroll: week.week_number * 7,
          max_marks: 100,
        },
        { onConflict: 'course_id,week_number' }
      );
      if (aErr) throw aErr;
      totalAssignments += 1;
    }

    // 4. Final Assessment (Exactly 15 questions spanning all weeks of the course)
    const finalQuestionCount = 15;
    const finalPool = [];
    for (let i = 0; i < finalQuestionCount; i += 1) {
      const src = courseFinalQuestions[i % courseFinalQuestions.length];
      finalPool.push({
        course_id: course.id,
        module_id: null,
        week_id: null,
        assessment_type: 'final',
        question_text: `[Final Exam Q${i + 1}] ${src.question_text}`,
        option_a: src.option_a,
        option_b: src.option_b,
        option_c: src.option_c,
        option_d: src.option_d,
        correct_option: src.correct_option,
        explanation: src.explanation,
        question_order: i + 1,
      });
    }

    await supabase.from('final_assessments').upsert(
      {
        course_id: course.id,
        title: `${course.course_name} — Final Comprehensive Assessment`,
        total_questions: finalPool.length,
        pass_percentage: 60,
      },
      { onConflict: 'course_id' }
    );

    const { error: fqErr } = await supabase.from('assessment_questions').insert(finalPool);
    if (fqErr) throw fqErr;
    totalQuestions += finalPool.length;
  }

  return {
    coursesProcessed: courses.length,
    totalModules,
    totalQuestions,
    totalAssignments,
    totalPdfs,
  };
}

async function refreshAllModulePdfs() {
  const supabase = getSupabaseClient();
  await ensurePrivateBuckets();

  const { data: courses, error: cErr } = await supabase
    .from('courses')
    .select('id, course_name, domain, description, duration_weeks');
  if (cErr) throw cErr;

  const courseMap = new Map((courses || []).map((c) => [c.id, c]));

  const { data: modules, error: mErr } = await supabase
    .from('course_modules')
    .select('*')
    .order('module_number', { ascending: true });
  if (mErr) throw mErr;

  const { data: materials, error: lmErr } = await supabase.from('learning_materials').select('*');
  if (lmErr) throw lmErr;

  const { data: allTopics, error: tErr } = await supabase
    .from('module_topics')
    .select('module_id, topic_title, topic_order')
    .order('topic_order', { ascending: true });
  if (tErr) throw tErr;

  const matByMod = new Map((materials || []).map((m) => [m.module_id, m]));
  const topicsByMod = new Map();
  for (const t of allTopics || []) {
    if (!topicsByMod.has(t.module_id)) topicsByMod.set(t.module_id, []);
    topicsByMod.get(t.module_id).push(t);
  }

  let refreshed = 0;
  for (const mod of modules || []) {
    const course = courseMap.get(mod.course_id);
    const material = matByMod.get(mod.id);
    if (!course || !material) continue;

    const pdfPath = material.pdf_path || `${course.id}/module-${mod.module_number}.pdf`;
    const bucket = material.pdf_bucket || BUCKETS.STUDY_MATERIALS;
    const pdfBuf = await generateModulePdfBuffer({
      course,
      module: mod,
      topics: topicsByMod.get(mod.id) || [],
      material,
    });
    await uploadBuffer(bucket, pdfPath, pdfBuf, 'application/pdf');
    refreshed += 1;
  }

  return { refreshed };
}

if (require.main === module) {
  const onlyRefresh = process.argv.includes('--refresh-pdfs');
  const job = onlyRefresh ? refreshAllModulePdfs() : seedLmsData({ uploadPdfs: true });
  job
    .then((summary) => {
      console.log('LMS Seeding Completed:', summary);
      process.exit(0);
    })
    .catch((err) => {
      console.error('LMS Seeding Failed:', err);
      process.exit(1);
    });
}

module.exports = {
  seedLmsData,
  refreshAllModulePdfs,
};
