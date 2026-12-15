(() => {
  const { escapeHtml, formatDate, showToast, initThemeToggle, syncNavbarAuth, requireAuthPage } =
    window.AppUI;

  const sidebar = document.getElementById('dashboard-sidebar');
  const mobileSidebarBtn = document.getElementById('mobile-sidebar-btn');
  const sidebarName = document.getElementById('sidebar-name');
  const sidebarEmail = document.getElementById('sidebar-email');

  const loadingBox = document.getElementById('course-dash-loading');
  const errorBox = document.getElementById('course-dash-error');
  const errorText = document.getElementById('course-dash-error-text');
  const contentBox = document.getElementById('course-dash-content');
  const viewSyllabusLink = document.getElementById('view-syllabus-link');

  const cdDomain = document.getElementById('cd-domain');
  const cdDuration = document.getElementById('cd-duration');
  const cdStatus = document.getElementById('cd-status');
  const cdTitle = document.getElementById('cd-title');
  const cdDescription = document.getElementById('cd-description');
  const cdCompletionPct = document.getElementById('cd-completion-pct');
  const cdCompletionBar = document.getElementById('cd-completion-bar');

  const mModules = document.getElementById('m-modules');
  const mWeeks = document.getElementById('m-weeks');
  const mWeeklyAssess = document.getElementById('m-weekly-assess');
  const mAssignments = document.getElementById('m-assignments');

  const modulesTreeList = document.getElementById('modules-tree-list');
  const materialPlaceholder = document.getElementById('material-placeholder');
  const materialLockedNotice = document.getElementById('material-locked-notice');
  const lockedNoticeTitle = document.getElementById('locked-notice-title');
  const lockedNoticeText = document.getElementById('locked-notice-text');
  const goWeekAssignmentBtn = document.getElementById('go-week-assignment-btn');
  const jumpUnlockedModuleBtn = document.getElementById('jump-unlocked-module-btn');
  const materialLoading = document.getElementById('material-loading');
  const materialView = document.getElementById('material-view');
  const matBadge = document.getElementById('mat-badge');
  const matTitle = document.getElementById('mat-title');
  const matTopics = document.getElementById('mat-topics');
  const weekWorkflowBanner = document.getElementById('week-workflow-banner');
  const matBody = document.getElementById('mat-body');
  const downloadModulePdfBtn = document.getElementById('download-module-pdf-btn');
  const takeModuleQuizBtn = document.getElementById('take-module-quiz-btn');

  // Interactive Continuous PDF.js viewer controls
  const pdfViewerPanel = document.getElementById('pdf-viewer-panel');
  const pdfFilenameEl = document.getElementById('pdf-filename');
  const pdfPrevBtn = document.getElementById('pdf-prev-btn');
  const pdfNextBtn = document.getElementById('pdf-next-btn');
  const pdfPageNumEl = document.getElementById('pdf-page-num');
  const pdfPageCountEl = document.getElementById('pdf-page-count');
  const pdfZoomOutBtn = document.getElementById('pdf-zoom-out-btn');
  const pdfZoomInBtn = document.getElementById('pdf-zoom-in-btn');
  const pdfZoomResetBtn = document.getElementById('pdf-zoom-reset-btn');
  const pdfZoomLabel = document.getElementById('pdf-zoom-label');
  const pdfFullscreenBtn = document.getElementById('pdf-fullscreen-btn');
  const pdfDownloadBtn = document.getElementById('pdf-download-btn');
  const pdfViewport = document.getElementById('pdf-viewport');
  const pdfLoading = document.getElementById('pdf-loading');
  const pdfError = document.getElementById('pdf-error');
  const pdfErrorText = document.getElementById('pdf-error-text');
  const pdfRetryBtn = document.getElementById('pdf-retry-btn');
  const pdfPagesContainer = document.getElementById('pdf-pages-container');

  const finalAssessmentBox = document.getElementById('final-assessment-box');
  const weeklyAssessmentsList = document.getElementById('weekly-assessments-list');
  const courseAssignmentsList = document.getElementById('course-assignments-list');
  const courseCertificateBox = document.getElementById('course-certificate-box');

  const quizModal = document.getElementById('quiz-modal');
  const closeQuizModalBtn = document.getElementById('close-quiz-modal-btn');
  const quizTypeBadge = document.getElementById('quiz-type-badge');
  const quizModalTitle = document.getElementById('quiz-modal-title');
  const quizLoading = document.getElementById('quiz-loading');
  const quizError = document.getElementById('quiz-error');
  const quizErrorText = document.getElementById('quiz-error-text');
  const quizForm = document.getElementById('quiz-form');
  const quizResult = document.getElementById('quiz-result');

  if (window.pdfjsLib && window.pdfjsLib.GlobalWorkerOptions) {
    window.pdfjsLib.GlobalWorkerOptions.workerSrc = './js/vendor/pdf.worker.min.js';
  }

  let activeCourseId = null;
  let workspaceData = null;
  let activeModule = null;
  let activeQuizContext = null; // { type: 'module'|'weekly'|'final', moduleId?, weekNumber? }
  let pendingLockedWeekNumber = null;

  // PDF viewer state (scoped strictly per moduleLoadSeq to guarantee module->PDF accuracy)
  let moduleLoadSeq = 0;
  let renderRunSeq = 0;
  let pdfDoc = null;
  let pdfPageNum = 1;
  let pdfZoomFactor = 1.0; // 1.0 == 100% responsive fit-width
  let activeRenderTasks = [];

  function switchTab(tabName) {
    document.querySelectorAll('.tab-panel').forEach((p) => p.classList.add('hidden'));
    document.getElementById(`tab-${tabName}`)?.classList.remove('hidden');

    document.querySelectorAll('[data-tab-target]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tabTarget === tabName);
    });
  }

  function renderHeader(data) {
    const { course, summary, enrollment } = data;
    cdDomain.textContent = course.domain;
    cdDuration.textContent = `${course.duration_weeks} weeks`;
    cdTitle.textContent = course.course_name;
    cdDescription.textContent = course.description || '';
    viewSyllabusLink.href = `./syllabus.html?id=${encodeURIComponent(course.id)}`;

    const pct = summary.completion_percentage || 0;
    cdCompletionPct.textContent = `${pct}%`;
    cdCompletionBar.style.width = `${pct}%`;
    cdCompletionBar.classList.toggle('completed', pct === 100);
    cdStatus.textContent =
      enrollment.status === 'completed'
        ? 'Completed'
        : pct > 0
        ? 'In Progress'
        : 'Enrolled';

    mModules.textContent = `${summary.completed_modules} / ${summary.total_modules}`;
    mWeeks.textContent = `${summary.completed_weeks} / ${summary.total_weeks}`;
    mWeeklyAssess.textContent = `${summary.passed_weekly_assessments} / ${summary.total_weekly_assessments}`;
    mAssignments.textContent = `${summary.assignments_submitted} / ${summary.total_assignments}`;
  }

  function renderModulesTree(weeks) {
    modulesTreeList.innerHTML = weeks
      .map((week) => {
        const modButtons = (week.modules || [])
          .map((mod) => {
            const isLocked = mod.status === 'locked';
            const isCompleted = mod.status === 'completed';
            const isSelected = activeModule && activeModule.id === mod.id;
            const statusClass = isCompleted ? 'cert-yes' : isLocked ? 'cert-no' : 'domain-badge';
            const statusLabel = isCompleted ? 'Completed' : isLocked ? 'Locked' : 'Unlocked';

            return `
              <button
                type="button"
                class="note-nav-item ${isSelected ? 'active' : ''} ${isLocked ? 'locked-item' : ''}"
                data-select-module="${escapeHtml(mod.id)}"
                ${isLocked ? 'title="Pass the previous module assessment to unlock"' : ''}
              >
                <div style="display:flex;justify-content:space-between;align-items:center;gap:0.4rem;">
                  <span class="note-nav-num">Module ${mod.module_number}</span>
                  <span class="cert-pill ${statusClass}">${statusLabel}</span>
                </div>
                <span class="note-nav-title">${escapeHtml(mod.title)}</span>
              </button>
            `;
          })
          .join('');

        let weekBadgeHtml = '';
        if (week.ready_for_assignment) {
          weekBadgeHtml = '<span class="cert-pill cert-no">Assignment Required</span>';
        } else if (week.ready_to_continue) {
          weekBadgeHtml = '<span class="cert-pill cert-yes">Ready for Next Week</span>';
        } else if (week.all_modules_completed && week.assignment_submitted) {
          weekBadgeHtml = '<span class="cert-pill cert-yes">Week Done</span>';
        }

        return `
          <div style="margin-bottom:1.1rem;">
            <div style="display:flex;justify-content:space-between;align-items:center;gap:0.4rem;flex-wrap:wrap;margin-bottom:0.45rem;">
              <div style="font-size:0.84rem;font-weight:700;color:var(--primary);">
                Week ${week.week_number}: ${escapeHtml(week.week_title)}
              </div>
              ${weekBadgeHtml}
            </div>
            <div class="notes-list">${modButtons}</div>
          </div>
        `;
      })
      .join('');
  }

  function renderMaterialSection(label, content, isCode = false) {
    if (!content || !String(content).trim()) return '';
    if (isCode) {
      return `
        <div class="material-block">
          <h4>${escapeHtml(label)}</h4>
          <pre class="code-block"><code>${escapeHtml(content)}</code></pre>
        </div>
      `;
    }
    return `
      <div class="material-block">
        <h4>${escapeHtml(label)}</h4>
        <p>${escapeHtml(content).replace(/\n/g, '<br />')}</p>
      </div>
    `;
  }

  function updatePdfToolbarState() {
    const ready = Boolean(pdfDoc);
    pdfPageNumEl.textContent = ready ? String(pdfPageNum) : '0';
    pdfPageCountEl.textContent = ready ? String(pdfDoc.numPages) : '0';
    pdfZoomLabel.textContent = `${Math.round(pdfZoomFactor * 100)}%`;

    pdfPrevBtn.disabled = !ready || pdfPageNum <= 1;
    pdfNextBtn.disabled = !ready || pdfPageNum >= pdfDoc.numPages;
    pdfZoomOutBtn.disabled = !ready || pdfZoomFactor <= 0.65;
    pdfZoomInBtn.disabled = !ready || pdfZoomFactor >= 2.15;
    pdfZoomResetBtn.disabled = !ready || Math.abs(pdfZoomFactor - 1.0) < 0.05;
    pdfFullscreenBtn.disabled = !ready;
    pdfDownloadBtn.disabled = !activeModule;
  }

  function cancelActivePdfRenders() {
    for (const task of activeRenderTasks) {
      try {
        task.cancel();
      } catch {
        // Ignore cancelled task
      }
    }
    activeRenderTasks = [];
  }

  function resetPdfViewer(filenameText = 'Loading...') {
    cancelActivePdfRenders();
    renderRunSeq += 1;
    if (pdfDoc && typeof pdfDoc.destroy === 'function') {
      pdfDoc.destroy().catch(() => {});
    }
    pdfDoc = null;
    pdfPageNum = 1;
    pdfFilenameEl.textContent = filenameText;
    pdfPagesContainer.innerHTML = '';
    pdfPagesContainer.classList.add('hidden');
    pdfError.classList.add('hidden');
    pdfLoading.classList.remove('hidden');
    updatePdfToolbarState();
  }

  function scrollToPdfPage(targetPage) {
    if (!pdfDoc) return;
    const clamped = Math.max(1, Math.min(pdfDoc.numPages, targetPage));
    const sheet = pdfPagesContainer.querySelector(`.pdf-page-sheet[data-page="${clamped}"]`);
    if (sheet) {
      sheet.scrollIntoView({ behavior: 'smooth', block: 'start' });
      pdfPageNum = clamped;
      updatePdfToolbarState();
    }
  }

  function syncCurrentPageFromScroll() {
    if (!pdfDoc) return;
    const sheets = Array.from(pdfPagesContainer.querySelectorAll('.pdf-page-sheet'));
    if (sheets.length === 0) return;

    const viewportRect = pdfViewport.getBoundingClientRect();
    const targetY = viewportRect.top + viewportRect.height * 0.35;
    let bestPage = 1;
    let bestDistance = Infinity;

    for (const sheet of sheets) {
      const rect = sheet.getBoundingClientRect();
      const center = rect.top + rect.height / 2;
      const dist = Math.abs(center - targetY);
      if (dist < bestDistance) {
        bestDistance = dist;
        bestPage = Number(sheet.dataset.page) || 1;
      }
    }

    if (bestPage !== pdfPageNum) {
      pdfPageNum = bestPage;
      updatePdfToolbarState();
    }
  }

  async function renderAllPdfPages(expectedSeq) {
    if (!pdfDoc || expectedSeq !== moduleLoadSeq) return;

    cancelActivePdfRenders();
    renderRunSeq += 1;
    const currentRun = renderRunSeq;

    pdfPagesContainer.innerHTML = '';
    pdfPagesContainer.classList.remove('hidden');
    pdfLoading.classList.add('hidden');
    pdfError.classList.add('hidden');

    const firstPage = await pdfDoc.getPage(1);
    if (expectedSeq !== moduleLoadSeq || currentRun !== renderRunSeq) return;

    const baseUnscaled = firstPage.getViewport({ scale: 1 });
    const availableWidth = Math.max(280, (pdfViewport.clientWidth || 760) - 44);
    const fitScale = Math.min(1.35, Math.max(0.55, availableWidth / baseUnscaled.width));
    const renderScale = fitScale * pdfZoomFactor;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const sheetSlots = [];
    for (let pageNumber = 1; pageNumber <= pdfDoc.numPages; pageNumber += 1) {
      const sheet = document.createElement('div');
      sheet.className = 'pdf-page-sheet';
      sheet.dataset.page = String(pageNumber);

      const pageTag = document.createElement('div');
      pageTag.className = 'pdf-page-badge';
      pageTag.textContent = `Page ${pageNumber} of ${pdfDoc.numPages}`;

      const canvas = document.createElement('canvas');
      canvas.className = 'pdf-page-canvas';

      sheet.appendChild(pageTag);
      sheet.appendChild(canvas);
      pdfPagesContainer.appendChild(sheet);
      sheetSlots.push({ pageNumber, canvas });
    }

    updatePdfToolbarState();

    for (const slot of sheetSlots) {
      if (expectedSeq !== moduleLoadSeq || currentRun !== renderRunSeq) return;
      const page = slot.pageNumber === 1 ? firstPage : await pdfDoc.getPage(slot.pageNumber);
      if (expectedSeq !== moduleLoadSeq || currentRun !== renderRunSeq) return;

      const viewport = page.getViewport({ scale: renderScale });
      const hiResViewport = page.getViewport({ scale: renderScale * dpr });

      slot.canvas.width = Math.floor(hiResViewport.width);
      slot.canvas.height = Math.floor(hiResViewport.height);
      slot.canvas.style.width = `${Math.floor(viewport.width)}px`;
      slot.canvas.style.height = `${Math.floor(viewport.height)}px`;

      const ctx = slot.canvas.getContext('2d');
      const task = page.render({
        canvasContext: ctx,
        viewport: hiResViewport,
      });
      activeRenderTasks.push(task);

      try {
        await task.promise;
      } catch (err) {
        if (err && err.name === 'RenderingCancelledException') return;
        throw err;
      }
    }

    if (expectedSeq === moduleLoadSeq && currentRun === renderRunSeq) {
      syncCurrentPageFromScroll();
      updatePdfToolbarState();
    }
  }

  async function loadModulePdf(courseId, moduleObj, expectedSeq) {
    const fallbackName = `FreeCourseHub-Module-${moduleObj.module_number}.pdf`;
    resetPdfViewer(fallbackName);
    pdfViewerPanel.dataset.courseId = courseId;
    pdfViewerPanel.dataset.moduleId = moduleObj.id;

    try {
      if (!window.pdfjsLib) {
        throw new Error('PDF.js library failed to initialize.');
      }

      const signedRes = await window.CourseApi.getModulePdfSignedUrl(courseId, moduleObj.id);
      if (expectedSeq !== moduleLoadSeq) return;

      const meta = signedRes?.data || {};
      if (meta.module_id !== moduleObj.id || meta.course_id !== courseId) {
        throw new Error('PDF metadata mismatch detected for selected module.');
      }

      pdfFilenameEl.textContent = meta.filename || fallbackName;

      let loadedDoc;
      try {
        loadedDoc = await window.pdfjsLib.getDocument({
          url: meta.signed_url,
          withCredentials: false,
        }).promise;
      } catch {
        const pdfBuffer = await window.CourseApi.fetchModulePdfBuffer(courseId, moduleObj.id);
        if (expectedSeq !== moduleLoadSeq) return;
        loadedDoc = await window.pdfjsLib.getDocument({ data: pdfBuffer }).promise;
      }

      if (expectedSeq !== moduleLoadSeq || !activeModule || activeModule.id !== moduleObj.id) {
        if (loadedDoc && typeof loadedDoc.destroy === 'function') {
          loadedDoc.destroy().catch(() => {});
        }
        return;
      }

      pdfDoc = loadedDoc;
      pdfPageNum = 1;
      pdfViewport.scrollTop = 0;
      await renderAllPdfPages(expectedSeq);
    } catch (err) {
      if (expectedSeq !== moduleLoadSeq) return;
      pdfLoading.classList.add('hidden');
      pdfPagesContainer.classList.add('hidden');
      pdfErrorText.textContent = err.message || 'Unable to display module PDF.';
      pdfError.classList.remove('hidden');
      updatePdfToolbarState();
    }
  }

  function renderWeekWorkflowBanner(weekNumber) {
    if (!weekWorkflowBanner || !workspaceData) {
      weekWorkflowBanner?.classList.add('hidden');
      return;
    }

    const weekObj = (workspaceData.weeks || []).find((w) => w.week_number === weekNumber);
    if (!weekObj) {
      weekWorkflowBanner.classList.add('hidden');
      return;
    }

    if (weekObj.ready_for_assignment) {
      weekWorkflowBanner.className = 'week-workflow-banner week-banner-assignment';
      weekWorkflowBanner.innerHTML = `
        <div>
          <strong>Week ${weekObj.week_number} Modules Completed!</strong>
          <p class="muted-text" style="margin:0.2rem 0 0;">
            You have completed all modules for Week ${weekObj.week_number}. Please complete the Week ${weekObj.week_number} assignment to unlock the next week.
          </p>
        </div>
        <button type="button" class="btn btn-primary btn-sm" data-open-week-assignment="${weekObj.week_number}">
          Go to Week ${weekObj.week_number} Assignment &rarr;
        </button>
      `;
      weekWorkflowBanner.classList.remove('hidden');
      return;
    }

    if (weekObj.ready_to_continue) {
      weekWorkflowBanner.className = 'week-workflow-banner week-banner-success';
      weekWorkflowBanner.innerHTML = `
        <div>
          <strong>Great work! You have completed this week's learning.</strong>
          <p class="muted-text" style="margin:0.2rem 0 0;">
            Week ${weekObj.week_number} modules and assignment are complete. Click below to unlock Week ${weekObj.week_number + 1}.
          </p>
        </div>
        <button type="button" class="btn btn-primary btn-sm" data-continue-week="${weekObj.week_number}">
          Continue to Next Week &rarr;
        </button>
      `;
      weekWorkflowBanner.classList.remove('hidden');
      return;
    }

    weekWorkflowBanner.classList.add('hidden');
    weekWorkflowBanner.innerHTML = '';
  }

  function openAssignmentForWeek(weekNumber) {
    switchTab('assignments');
    const card = courseAssignmentsList.querySelector(`[data-assignment-week="${weekNumber}"]`);
    if (card) {
      card.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  async function handleContinueToNextWeek(weekNumber, triggerBtn) {
    if (triggerBtn) {
      triggerBtn.disabled = true;
      triggerBtn.textContent = 'Unlocking Next Week...';
    }
    try {
      const res = await window.CourseApi.continueToNextWeek(activeCourseId, weekNumber);
      showToast(res.message || 'Next week unlocked!', 'success');
      await loadWorkspace({ keepActiveModule: false });
      switchTab('modules');
      const targetMod = res?.data?.unlocked_module;
      if (targetMod?.id) {
        await openModule(targetMod.id);
      }
    } catch (err) {
      showToast(err.message, 'error');
      if (triggerBtn) {
        triggerBtn.disabled = false;
        triggerBtn.textContent = 'Continue to Next Week';
      }
    }
  }

  async function openModule(moduleId) {
    moduleLoadSeq += 1;
    const currentSeq = moduleLoadSeq;

    const allMods = workspaceData ? workspaceData.weeks.flatMap((w) => w.modules || []) : [];
    const clickedMod = allMods.find((m) => m.id === moduleId);

    materialPlaceholder.classList.add('hidden');
    materialLockedNotice.classList.add('hidden');

    if (clickedMod && clickedMod.status === 'locked') {
      activeModule = null;
      resetPdfViewer('Locked');
      materialView.classList.add('hidden');
      materialLoading.classList.add('hidden');
      lockedNoticeTitle.textContent = `Module ${clickedMod.module_number}: ${clickedMod.title}`;
      lockedNoticeText.textContent =
        clickedMod.lock_message ||
        (clickedMod.module_number > 1
          ? `This module is locked. Complete and pass Module ${clickedMod.module_number - 1}'s assessment to unlock its notes and PDF study guide.`
          : 'This module is currently locked.');

      if (clickedMod.lock_reason === 'ASSIGNMENT_REQUIRED' || clickedMod.lock_reason === 'CONTINUE_REQUIRED') {
        pendingLockedWeekNumber = Math.max(1, clickedMod.week_number - 1);
        goWeekAssignmentBtn.textContent =
          clickedMod.lock_reason === 'CONTINUE_REQUIRED'
            ? `Open Week ${pendingLockedWeekNumber} & Continue`
            : `Complete Week ${pendingLockedWeekNumber} Assignment`;
        goWeekAssignmentBtn.classList.remove('hidden');
      } else {
        pendingLockedWeekNumber = null;
        goWeekAssignmentBtn.classList.add('hidden');
      }

      materialLockedNotice.classList.remove('hidden');
      renderModulesTree(workspaceData.weeks);
      return;
    }

    materialView.classList.add('hidden');
    materialLoading.classList.remove('hidden');

    try {
      const res = await window.CourseApi.getLmsModuleContent(activeCourseId, moduleId);
      if (currentSeq !== moduleLoadSeq) return;

      const { module, topics, material, attempts } = res.data;
      activeModule = module;

      matBadge.textContent = `Week ${module.week_number} • Module ${module.module_number}`;
      matTitle.textContent = module.title;
      matTopics.textContent = `Topics: ${(topics || []).map((t) => t.topic_title).join(' | ')}`;

      const objList = (module.learning_objectives || [])
        .map((o) => `<li>${escapeHtml(o)}</li>`)
        .join('');

      const attemptsBadge =
        attempts && attempts.length > 0
          ? `<div class="material-block">
              <h4>Assessment Attempts</h4>
              <div class="scores-list">
                ${attempts
                  .map(
                    (a) =>
                      `<span class="cert-pill ${a.passed ? 'cert-yes' : 'cert-no'}">Attempt #${
                        a.attempt_number
                      }: ${a.marks_obtained}/${a.total_marks} (${a.percentage}%) ${
                        a.passed ? 'Passed' : 'Failed'
                      }</span>`
                  )
                  .join('')}
              </div>
            </div>`
          : '';

      matBody.innerHTML = `
        ${renderMaterialSection('Module Description', module.description)}
        ${renderMaterialSection('Introduction', material.introduction)}
        <div class="material-block">
          <h4>Learning Objectives</h4>
          <ul class="clean-list">${objList}</ul>
        </div>
        ${renderMaterialSection('Detailed Theory', material.theory_explanation)}
        ${renderMaterialSection('Programming Syntax', material.programming_syntax, true)}
        ${renderMaterialSection('Step-by-Step Syntax Explanation', material.syntax_explanation)}
        ${renderMaterialSection('Practical Examples', material.practical_examples)}
        ${renderMaterialSection('Sample Program', material.sample_program, true)}
        ${renderMaterialSection('Expected Output', material.expected_output, true)}
        ${renderMaterialSection('Real-World Applications', material.real_world_applications)}
        ${renderMaterialSection('Practice Exercises', material.practice_exercises)}
        ${renderMaterialSection('Module Summary', material.module_summary)}
        ${attemptsBadge}
      `;

      materialLoading.classList.add('hidden');
      materialView.classList.remove('hidden');
      renderWeekWorkflowBanner(module.week_number);

      // Refresh tree status silently so active selection & assessment unlock status stay current
      renderModulesTree(workspaceData.weeks);

      // Load this exact module's protected PDF into the interactive viewer
      loadModulePdf(activeCourseId, module, currentSeq);
    } catch (err) {
      if (currentSeq !== moduleLoadSeq) return;
      materialLoading.classList.add('hidden');
      materialPlaceholder.classList.remove('hidden');
      showToast(err.message, 'error');
    }
  }

  function renderAssessmentsTab(data) {
    const { final_assessment, weeks, summary } = data;

    if (final_assessment) {
      const latestFinal = final_assessment.attempts?.[0] || null;
      finalAssessmentBox.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:1rem;">
          <div>
            <span class="pill-badge">Final Certification Exam • ${final_assessment.total_questions} Questions</span>
            <h2 style="margin:0.3rem 0;">${escapeHtml(final_assessment.title)}</h2>
            <p class="muted-text" style="margin:0;">
              ${
                final_assessment.unlocked
                  ? 'All prerequisites met! Pass with at least ' +
                    final_assessment.pass_percentage +
                    '% to earn your FreeCourseHub Certificate.'
                  : `Complete all ${summary.total_modules} modules, ${summary.total_weekly_assessments} weekly assessments, and ${summary.total_assignments} assignments to unlock.`
              }
            </p>
            ${
              latestFinal
                ? `<p style="margin:0.65rem 0 0;font-size:0.9rem;">
                    Latest Attempt (#${latestFinal.attempt_number}): <strong>${latestFinal.marks_obtained}/${latestFinal.total_marks} (${latestFinal.percentage}%)</strong>
                    <span class="cert-pill ${latestFinal.passed ? 'cert-yes' : 'cert-no'}">${
                      latestFinal.passed ? 'PASSED' : 'FAILED'
                    }</span>
                  </p>`
                : ''
            }
          </div>
          <div>
            <button
              type="button"
              class="btn btn-primary"
              id="start-final-exam-btn"
              ${final_assessment.unlocked ? '' : 'disabled'}
            >
              ${final_assessment.passed ? 'Retake Final Exam' : final_assessment.unlocked ? 'Start 15-Question Final Exam' : 'Locked'}
            </button>
          </div>
        </div>
      `;
    }

    weeklyAssessmentsList.innerHTML = weeks
      .map((week) => {
        const wa = week.weekly_assessment;
        if (!wa) return '';
        const latest = week.weekly_attempts?.[0] || null;
        const badgeClass = week.weekly_assessment_passed
          ? 'cert-yes'
          : week.weekly_assessment_unlocked
          ? 'domain-badge'
          : 'cert-no';
        const badgeText = week.weekly_assessment_passed
          ? 'Passed'
          : week.weekly_assessment_unlocked
          ? 'Unlocked'
          : 'Locked';

        return `
          <div class="card-panel dash-item-card">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:0.5rem;">
              <div>
                <span class="domain-badge">Week ${week.week_number}</span>
                <h4 style="margin:0.4rem 0 0.25rem;">${escapeHtml(wa.title)}</h4>
              </div>
              <span class="cert-pill ${badgeClass}">${badgeText}</span>
            </div>
            <p class="muted-text" style="margin:0 0 0.75rem;font-size:0.86rem;">
              Questions: ${wa.total_questions} &bull; Pass Mark: ${wa.pass_percentage}%
              ${
                latest
                  ? `<br />Last Attempt: <strong>${latest.marks_obtained}/${latest.total_marks} (${latest.percentage}%)</strong> on ${escapeHtml(
                      formatDate(latest.submitted_at)
                    )}`
                  : ''
              }
            </p>
            <button
              type="button"
              class="btn btn-outline btn-sm"
              data-start-weekly="${week.week_number}"
              ${week.weekly_assessment_unlocked ? '' : 'disabled'}
            >
              ${
                week.weekly_assessment_passed
                  ? 'Retake Weekly Assessment'
                  : week.weekly_assessment_unlocked
                  ? 'Take Weekly Assessment'
                  : 'Complete Week Modules First'
              }
            </button>
          </div>
        `;
      })
      .join('');
  }

  function renderAssignmentsTab(weeks) {
    courseAssignmentsList.innerHTML = weeks
      .map((week) => {
        const a = week.assignment;
        if (!a) return '';
        const sub = week.assignment_submission;

        let workflowCardHtml = '';
        if (week.ready_for_assignment) {
          workflowCardHtml = `
            <div class="week-workflow-banner week-banner-assignment" style="margin-bottom:1rem;">
              <div>
                <strong>Week ${week.week_number} Modules Complete!</strong>
                <p class="muted-text" style="margin:0.2rem 0 0;">
                  Complete and submit this assignment to unlock Week ${week.week_number + 1}.
                </p>
              </div>
            </div>
          `;
        } else if (week.ready_to_continue) {
          workflowCardHtml = `
            <div class="week-workflow-banner week-banner-success" style="margin-bottom:1rem;">
              <div>
                <strong>Great work! You have completed this week's learning.</strong>
                <p class="muted-text" style="margin:0.2rem 0 0;">
                  Click below to unlock Week ${week.week_number + 1}'s modules.
                </p>
              </div>
              <button type="button" class="btn btn-primary btn-sm" data-continue-week="${week.week_number}">
                Continue to Next Week &rarr;
              </button>
            </div>
          `;
        } else if (week.all_modules_completed && week.assignment_submitted && !week.has_next_week) {
          workflowCardHtml = `
            <div class="week-workflow-banner week-banner-success" style="margin-bottom:1rem;">
              <div>
                <strong>Great work! You have completed this week's learning.</strong>
                <p class="muted-text" style="margin:0.2rem 0 0;">
                  All weekly modules and assignments are complete! Proceed to Weekly &amp; Final Assessments.
                </p>
              </div>
            </div>
          `;
        }

        return `
          <div class="card-panel" data-assignment-week="${week.week_number}">
            <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:0.5rem;">
              <div>
                <span class="domain-badge">Week ${week.week_number} Assignment</span>
                <h3 style="margin:0.35rem 0 0.25rem;">${escapeHtml(a.title)}</h3>
                <p class="muted-text" style="margin:0;font-size:0.84rem;">
                  Deadline: ${escapeHtml(formatDate(a.due_date))} &bull; Max Marks: ${a.max_marks}
                </p>
              </div>
              <span class="cert-pill ${sub ? 'cert-yes' : 'cert-no'}">
                ${sub ? `Evaluated • ${sub.marks_obtained}/${a.max_marks}` : 'Pending Submission'}
              </span>
            </div>

            ${workflowCardHtml}

            <p style="margin:0.85rem 0;">${escapeHtml(a.instructions)}</p>

            ${
              sub
                ? `<div class="detail-subcard" style="margin-bottom:1rem;">
                    <strong>Evaluation Result &amp; Feedback:</strong>
                    <p style="margin:0.35rem 0 0;font-size:0.9rem;">${escapeHtml(sub.feedback)} (Submitted ${escapeHtml(
                    formatDate(sub.submitted_at)
                  )})</p>
                    ${
                      sub.file_name
                        ? `<button type="button" class="btn btn-outline btn-sm" style="margin-top:0.5rem;" data-download-assign-file="${escapeHtml(
                            a.id
                          )}" data-file-name="${escapeHtml(sub.file_name)}">Download Submitted File (${escapeHtml(
                            sub.file_name
                          )})</button>`
                        : ''
                    }
                  </div>`
                : ''
            }

            <form class="assignment-submit-form" data-assignment-id="${escapeHtml(a.id)}">
              <div class="form-field">
                <label>Your Written Solution / Code Explanation</label>
                <textarea rows="3" name="answer_text" placeholder="Explain your approach, code snippet, and expected output...">${escapeHtml(
                  sub?.answer_text || ''
                )}</textarea>
              </div>
              <div class="form-row" style="margin-top:0.75rem;align-items:end;">
                <div class="form-field">
                  <label>Optional File Upload (PDF, TXT, MD, JS, PY, HTML, CSS, ZIP — max 5 MB)</label>
                  <input type="file" name="file" accept=".pdf,.txt,.md,.js,.py,.html,.css,.zip" />
                </div>
                <button type="submit" class="btn btn-primary btn-sm">
                  ${sub ? 'Resubmit Assignment' : 'Submit Assignment'}
                </button>
              </div>
            </form>
          </div>
        `;
      })
      .join('');
  }

  function renderCertificateTab(data) {
    const { certificate, summary, course } = data;
    if (certificate) {
      courseCertificateBox.innerHTML = `
        <div class="card-panel certificate-showcase">
          <span class="pill-badge">Verified Completion Certificate</span>
          <h2 style="margin:0.5rem 0 0.25rem;">Certificate of Completion</h2>
          <p class="muted-text" style="margin:0 0 1.25rem;">FreeCourseHub Official Credential</p>

          <div class="details-meta-list" style="margin-bottom:1.25rem;">
            <div><strong>Student Name:</strong> ${escapeHtml(certificate.student_name)}</div>
            <div><strong>Course Name:</strong> ${escapeHtml(certificate.course_name)}</div>
            <div><strong>Course Duration:</strong> ${escapeHtml(certificate.course_duration)}</div>
            <div><strong>Certificate ID:</strong> <code>${escapeHtml(certificate.certificate_code)}</code></div>
            <div><strong>Start Date:</strong> ${escapeHtml(formatDate(certificate.course_start_date))}</div>
            <div><strong>Completion Date:</strong> ${escapeHtml(formatDate(certificate.course_completion_date))}</div>
            <div><strong>Final Score:</strong> ${certificate.final_percentage}% (${certificate.final_score}/${certificate.final_total_marks} marks)</div>
            <div><strong>Issue Date:</strong> ${escapeHtml(formatDate(certificate.issued_at))}</div>
          </div>

          <button
            type="button"
            class="btn btn-primary"
            id="download-course-cert-btn"
            data-cert-id="${escapeHtml(certificate.id)}"
            data-cert-code="${escapeHtml(certificate.certificate_code)}"
          >
            Download Official Certificate PDF
          </button>
        </div>
      `;
      return;
    }

    courseCertificateBox.innerHTML = `
      <div class="card-panel">
        <span class="pill-badge">Certificate Requirements</span>
        <h2 style="margin:0.5rem 0 0.35rem;">Earn Your ${escapeHtml(course.course_name)} Certificate</h2>
        <p class="muted-text">Complete every requirement below to automatically generate and download your official PDF certificate:</p>
        <ul class="clean-list" style="margin-top:0.85rem;">
          <li>Modules completed: <strong>${summary.completed_modules} / ${summary.total_modules}</strong></li>
          <li>Weekly assessments passed: <strong>${summary.passed_weekly_assessments} / ${summary.total_weekly_assessments}</strong></li>
          <li>Weekly assignments submitted: <strong>${summary.assignments_submitted} / ${summary.total_assignments}</strong></li>
          <li>Final 15-question assessment: <strong>${summary.final_assessment_passed ? 'Passed' : summary.final_assessment_unlocked ? 'Unlocked — Ready to Take' : 'Locked until above items complete'}</strong></li>
        </ul>
      </div>
    `;
  }

  async function loadWorkspace({ keepActiveModule = true } = {}) {
    try {
      const res = await window.CourseApi.getLmsCourseWorkspace(activeCourseId);
      workspaceData = res.data;

      renderHeader(workspaceData);
      renderModulesTree(workspaceData.weeks);
      renderAssessmentsTab(workspaceData);
      renderAssignmentsTab(workspaceData.weeks);
      renderCertificateTab(workspaceData);
      if (activeModule) {
        renderWeekWorkflowBanner(activeModule.week_number);
      }

      loadingBox.classList.add('hidden');
      contentBox.classList.remove('hidden');

      if (!keepActiveModule || !activeModule) {
        const allMods = workspaceData.weeks.flatMap((w) => w.modules || []);
        const firstUnlocked =
          allMods.find((m) => m.status === 'unlocked') ||
          allMods.find((m) => m.status === 'completed');
        if (firstUnlocked) {
          await openModule(firstUnlocked.id);
        }
      }
    } catch (err) {
      loadingBox.classList.add('hidden');
      errorText.textContent = err.message;
      errorBox.classList.remove('hidden');
    }
  }

  async function openQuizModal({ type, title, badge, moduleId = null, weekNumber = null }) {
    activeQuizContext = { type, moduleId, weekNumber };
    quizTypeBadge.textContent = badge;
    quizModalTitle.textContent = title;
    quizLoading.classList.remove('hidden');
    quizError.classList.add('hidden');
    quizForm.classList.add('hidden');
    quizResult.classList.add('hidden');
    quizModal.classList.remove('hidden');

    try {
      let res;
      if (type === 'module') {
        res = await window.CourseApi.getModuleAssessment(activeCourseId, moduleId);
      } else if (type === 'weekly') {
        res = await window.CourseApi.getWeeklyAssessment(activeCourseId, weekNumber);
      } else {
        res = await window.CourseApi.getFinalAssessment(activeCourseId);
      }

      const questions = res.data.questions || [];
      quizForm.innerHTML =
        questions
          .map(
            (q) => `
              <div class="quiz-question-card">
                <p class="quiz-q-title"><strong>Q${q.question_order}.</strong> ${escapeHtml(q.question_text)}</p>
                <div class="quiz-options">
                  ${['A', 'B', 'C', 'D']
                    .map(
                      (opt) => `
                        <label class="quiz-option">
                          <input type="radio" name="q_${escapeHtml(q.id)}" value="${opt}" required />
                          <span><strong>${opt}.</strong> ${escapeHtml(q[`option_${opt.toLowerCase()}`])}</span>
                        </label>
                      `
                    )
                    .join('')}
                </div>
              </div>
            `
          )
          .join('') +
        `<div class="modal-footer">
          <button type="submit" id="submit-quiz-btn" class="btn btn-primary">Submit Assessment</button>
        </div>`;

      quizLoading.classList.add('hidden');
      quizForm.classList.remove('hidden');
    } catch (err) {
      quizLoading.classList.add('hidden');
      quizErrorText.textContent = err.message;
      quizError.classList.remove('hidden');
    }
  }

  quizForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!activeQuizContext) return;

    const answers = {};
    let unanswered = false;
    quizForm.querySelectorAll('.quiz-question-card').forEach((card) => {
      const checked = card.querySelector('input[type="radio"]:checked');
      const anyInput = card.querySelector('input[type="radio"]');
      const qId = anyInput.name.replace(/^q_/, '');
      if (!checked) {
        unanswered = true;
      } else {
        answers[qId] = checked.value;
      }
    });

    if (unanswered) {
      quizErrorText.textContent = 'Please answer every question before submitting.';
      quizError.classList.remove('hidden');
      return;
    }

    quizError.classList.add('hidden');
    const submitBtn = document.getElementById('submit-quiz-btn');
    submitBtn.disabled = true;
    submitBtn.textContent = 'Grading...';

    try {
      let res;
      if (activeQuizContext.type === 'module') {
        res = await window.CourseApi.submitModuleAssessment(
          activeCourseId,
          activeQuizContext.moduleId,
          answers
        );
      } else if (activeQuizContext.type === 'weekly') {
        res = await window.CourseApi.submitWeeklyAssessment(
          activeCourseId,
          activeQuizContext.weekNumber,
          answers
        );
      } else {
        res = await window.CourseApi.submitFinalAssessment(activeCourseId, answers);
      }

      const { attempt, breakdown, certificate, week_status: weekStatus } = res.data;
      quizForm.classList.add('hidden');
      quizResult.classList.remove('hidden');

      const certNote = certificate
        ? `<div class="form-success" style="margin-top:0.85rem;">
            Certificate Generated! ID: <strong>${escapeHtml(certificate.certificate_code)}</strong> — visit the Certificate tab to download your PDF.
          </div>`
        : '';

      const weekAssignmentPrompt =
        attempt.passed && weekStatus?.ready_for_assignment
          ? `<div class="week-workflow-banner week-banner-assignment" style="margin-top:0.85rem;">
              <div>
                <strong>Week ${weekStatus.week_number} Modules Completed!</strong>
                <p class="muted-text" style="margin:0.2rem 0 0;">
                  Please complete the Week ${weekStatus.week_number} assignment to unlock Week ${weekStatus.week_number + 1}.
                </p>
              </div>
              <button type="button" class="btn btn-primary btn-sm" data-open-week-assignment="${weekStatus.week_number}">
                Go to Week ${weekStatus.week_number} Assignment &rarr;
              </button>
            </div>`
          : '';

      quizResult.innerHTML = `
        <div class="card-panel" style="margin-bottom:1rem;">
          <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:0.5rem;">
            <h3 style="margin:0;">Score: ${attempt.marks_obtained} / ${attempt.total_marks} (${attempt.percentage}%)</h3>
            <span class="cert-pill ${attempt.passed ? 'cert-yes' : 'cert-no'}">
              ${attempt.passed ? 'PASSED' : 'FAILED — RETAKE AVAILABLE'}
            </span>
          </div>
          <p class="muted-text" style="margin:0.5rem 0 0;">${escapeHtml(res.message)}</p>
          ${certNote}
          ${weekAssignmentPrompt}
        </div>
        <div class="quiz-breakdown">
          ${(breakdown || [])
            .map(
              (b) => `
                <div class="quiz-question-card">
                  <p style="margin:0 0 0.3rem;"><strong>Q${b.question_order}.</strong> ${escapeHtml(b.question_text)}</p>
                  <p style="margin:0;font-size:0.88rem;">
                    Your answer: <strong>${b.selected_option}</strong> &bull;
                    Correct answer: <strong>${b.correct_option}</strong> &bull;
                    <span class="${b.is_correct ? 'text-success' : 'text-danger'}">${
                      b.is_correct ? 'Correct' : 'Incorrect'
                    }</span>
                  </p>
                  <p class="muted-text" style="margin:0.25rem 0 0;font-size:0.84rem;">${escapeHtml(b.explanation)}</p>
                </div>
              `
            )
            .join('')}
        </div>
        <div class="modal-footer">
          ${
            !attempt.passed
              ? '<button type="button" id="retake-quiz-btn" class="btn btn-primary btn-sm">Retake Assessment</button>'
              : ''
          }
          <button type="button" id="done-quiz-btn" class="btn btn-outline btn-sm">Close</button>
        </div>
      `;

      showToast(res.message, attempt.passed ? 'success' : 'error');
      await loadWorkspace({ keepActiveModule: true });
    } catch (err) {
      quizErrorText.textContent = err.message;
      quizError.classList.remove('hidden');
      submitBtn.disabled = false;
      submitBtn.textContent = 'Submit Assessment';
    }
  });

  quizResult.addEventListener('click', (event) => {
    const assignBtn = event.target.closest('[data-open-week-assignment]');
    if (assignBtn) {
      quizModal.classList.add('hidden');
      openAssignmentForWeek(Number(assignBtn.dataset.openWeekAssignment));
      return;
    }
    if (event.target.id === 'done-quiz-btn') {
      quizModal.classList.add('hidden');
    } else if (event.target.id === 'retake-quiz-btn' && activeQuizContext) {
      openQuizModal({
        ...activeQuizContext,
        title: quizModalTitle.textContent,
        badge: quizTypeBadge.textContent,
      });
    }
  });

  closeQuizModalBtn.addEventListener('click', () => quizModal.classList.add('hidden'));

  document.querySelectorAll('[data-tab-target]').forEach((btn) => {
    btn.addEventListener('click', () => {
      switchTab(btn.dataset.tabTarget);
      sidebar.classList.remove('open');
    });
  });

  modulesTreeList.addEventListener('click', (event) => {
    const btn = event.target.closest('[data-select-module]');
    if (!btn) return;
    openModule(btn.dataset.selectModule);
  });

  goWeekAssignmentBtn?.addEventListener('click', () => {
    if (pendingLockedWeekNumber) {
      openAssignmentForWeek(pendingLockedWeekNumber);
    } else {
      switchTab('assignments');
    }
  });

  weekWorkflowBanner?.addEventListener('click', (event) => {
    const assignBtn = event.target.closest('[data-open-week-assignment]');
    if (assignBtn) {
      openAssignmentForWeek(Number(assignBtn.dataset.openWeekAssignment));
      return;
    }
    const contBtn = event.target.closest('[data-continue-week]');
    if (contBtn) {
      handleContinueToNextWeek(Number(contBtn.dataset.continueWeek), contBtn);
    }
  });

  jumpUnlockedModuleBtn.addEventListener('click', () => {
    if (!workspaceData) return;
    const allMods = workspaceData.weeks.flatMap((w) => w.modules || []);
    const target = allMods.find((m) => m.status === 'unlocked') || allMods.find((m) => m.status === 'completed');
    if (target) {
      openModule(target.id);
    }
  });

  async function handlePdfDownload(triggerBtn, idleLabel) {
    if (!activeModule) return;
    triggerBtn.disabled = true;
    triggerBtn.textContent = 'Preparing PDF...';
    try {
      await window.CourseApi.downloadModulePdf(
        activeCourseId,
        activeModule.id,
        activeModule.module_number
      );
      showToast('Module study guide PDF downloaded!', 'success');
      await loadWorkspace({ keepActiveModule: true });
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      triggerBtn.disabled = false;
      triggerBtn.textContent = idleLabel;
    }
  }

  downloadModulePdfBtn.addEventListener('click', () =>
    handlePdfDownload(downloadModulePdfBtn, 'Download Module PDF')
  );

  pdfDownloadBtn.addEventListener('click', () =>
    handlePdfDownload(pdfDownloadBtn, 'Download PDF')
  );

  pdfViewport.addEventListener('scroll', syncCurrentPageFromScroll, { passive: true });

  pdfPrevBtn.addEventListener('click', () => {
    if (!pdfDoc || pdfPageNum <= 1) return;
    scrollToPdfPage(pdfPageNum - 1);
  });

  pdfNextBtn.addEventListener('click', () => {
    if (!pdfDoc || pdfPageNum >= pdfDoc.numPages) return;
    scrollToPdfPage(pdfPageNum + 1);
  });

  pdfZoomInBtn.addEventListener('click', () => {
    if (!pdfDoc || pdfZoomFactor >= 2.15) return;
    pdfZoomFactor = Math.min(2.2, +(pdfZoomFactor + 0.2).toFixed(2));
    renderAllPdfPages(moduleLoadSeq).catch((err) => showToast(err.message, 'error'));
  });

  pdfZoomOutBtn.addEventListener('click', () => {
    if (!pdfDoc || pdfZoomFactor <= 0.65) return;
    pdfZoomFactor = Math.max(0.6, +(pdfZoomFactor - 0.2).toFixed(2));
    renderAllPdfPages(moduleLoadSeq).catch((err) => showToast(err.message, 'error'));
  });

  pdfZoomResetBtn.addEventListener('click', () => {
    if (!pdfDoc) return;
    pdfZoomFactor = 1.0;
    renderAllPdfPages(moduleLoadSeq).catch((err) => showToast(err.message, 'error'));
  });

  pdfRetryBtn.addEventListener('click', () => {
    if (!activeModule || !activeCourseId) return;
    loadModulePdf(activeCourseId, activeModule, moduleLoadSeq);
  });

  function syncFullscreenButtonLabel() {
    const isFs =
      document.fullscreenElement === pdfViewerPanel ||
      pdfViewerPanel.classList.contains('pdf-pseudo-fullscreen');
    pdfFullscreenBtn.textContent = isFs ? 'Exit Fullscreen' : 'Fullscreen';
    if (pdfDoc) {
      setTimeout(() => {
        renderAllPdfPages(moduleLoadSeq).catch(() => {});
      }, 120);
    }
  }

  pdfFullscreenBtn.addEventListener('click', async () => {
    const isNativeFs = document.fullscreenElement === pdfViewerPanel;
    const isPseudoFs = pdfViewerPanel.classList.contains('pdf-pseudo-fullscreen');

    if (isNativeFs) {
      await document.exitFullscreen().catch(() => {});
      syncFullscreenButtonLabel();
      return;
    }
    if (isPseudoFs) {
      pdfViewerPanel.classList.remove('pdf-pseudo-fullscreen');
      syncFullscreenButtonLabel();
      return;
    }

    if (typeof pdfViewerPanel.requestFullscreen === 'function') {
      try {
        await pdfViewerPanel.requestFullscreen();
        syncFullscreenButtonLabel();
        return;
      } catch {
        // Fall through to pseudo-fullscreen if browser blocks native fullscreen
      }
    }
    pdfViewerPanel.classList.add('pdf-pseudo-fullscreen');
    syncFullscreenButtonLabel();
  });

  document.addEventListener('fullscreenchange', syncFullscreenButtonLabel);
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && pdfViewerPanel.classList.contains('pdf-pseudo-fullscreen')) {
      pdfViewerPanel.classList.remove('pdf-pseudo-fullscreen');
      syncFullscreenButtonLabel();
    }
  });

  takeModuleQuizBtn.addEventListener('click', () => {
    if (!activeModule) return;
    openQuizModal({
      type: 'module',
      moduleId: activeModule.id,
      badge: `Module ${activeModule.module_number} Assessment`,
      title: activeModule.title,
    });
  });

  weeklyAssessmentsList.addEventListener('click', (event) => {
    const btn = event.target.closest('[data-start-weekly]');
    if (!btn) return;
    const weekNumber = Number(btn.dataset.startWeekly);
    openQuizModal({
      type: 'weekly',
      weekNumber,
      badge: `Week ${weekNumber} Assessment`,
      title: `Week ${weekNumber} Assessment`,
    });
  });

  finalAssessmentBox.addEventListener('click', (event) => {
    if (event.target.id !== 'start-final-exam-btn') return;
    openQuizModal({
      type: 'final',
      badge: 'Final Assessment (15 Questions)',
      title: workspaceData?.final_assessment?.title || 'Final Assessment',
    });
  });

  courseAssignmentsList.addEventListener('submit', async (event) => {
    const form = event.target.closest('.assignment-submit-form');
    if (!form) return;
    event.preventDefault();

    const assignmentId = form.dataset.assignmentId;
    const answerText = form.querySelector('textarea[name="answer_text"]').value;
    const fileInput = form.querySelector('input[type="file"]');
    const file = fileInput?.files?.[0] || null;
    const btn = form.querySelector('button[type="submit"]');

    btn.disabled = true;
    btn.textContent = 'Submitting...';

    try {
      const res = await window.CourseApi.submitAssignment(activeCourseId, assignmentId, {
        answerText,
        file,
      });
      showToast(res.message || 'Assignment submitted!', 'success');
      await loadWorkspace({ keepActiveModule: true });
    } catch (err) {
      showToast(err.message, 'error');
      btn.disabled = false;
      btn.textContent = 'Submit Assignment';
    }
  });

  courseAssignmentsList.addEventListener('click', async (event) => {
    const contBtn = event.target.closest('[data-continue-week]');
    if (contBtn) {
      await handleContinueToNextWeek(Number(contBtn.dataset.continueWeek), contBtn);
      return;
    }

    const btn = event.target.closest('[data-download-assign-file]');
    if (!btn) return;
    try {
      await window.CourseApi.downloadAssignmentFile(
        activeCourseId,
        btn.dataset.downloadAssignFile,
        btn.dataset.fileName
      );
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  courseCertificateBox.addEventListener('click', async (event) => {
    const btn = event.target.closest('#download-course-cert-btn');
    if (!btn) return;
    btn.disabled = true;
    btn.textContent = 'Downloading...';
    try {
      await window.CourseApi.downloadCertificatePdf(btn.dataset.certId, btn.dataset.certCode);
      showToast('Certificate PDF downloaded!', 'success');
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Download Official Certificate PDF';
    }
  });

  mobileSidebarBtn?.addEventListener('click', () => {
    sidebar.classList.toggle('open');
  });

  (async () => {
    initThemeToggle();
    syncNavbarAuth();
    const authData = await requireAuthPage();
    if (!authData) return;

    sidebarName.textContent = authData.profile?.full_name || 'Student';
    sidebarEmail.textContent = authData.user?.email || '';

    const params = new URLSearchParams(window.location.search);
    activeCourseId = params.get('courseId');
    if (!activeCourseId) {
      loadingBox.classList.add('hidden');
      errorText.textContent = 'No course ID was provided.';
      errorBox.classList.remove('hidden');
      return;
    }

    const initialTab = params.get('tab');
    if (initialTab && ['modules', 'assessments', 'assignments', 'certificate'].includes(initialTab)) {
      switchTab(initialTab);
    }

    await loadWorkspace({ keepActiveModule: false });
  })();
})();
