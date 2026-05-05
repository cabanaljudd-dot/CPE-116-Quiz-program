// Basic JavaScript for QuizMaster

// Authentication state
let isAuthenticated = false;
let currentUserRole = null;
let authToken = null;
let isSubmittingQuiz = false;
let quizTimerInterval = null;
let quizTimeRemaining = 0;

// API base: always use backend server port 3001 for local development
const apiBase = window.location.origin.includes('3001') ? window.location.origin : 'http://localhost:3001';

// Safe localStorage access
function getSafeLocalStorage(key, defaultValue = null) {
  try {
    const value = localStorage.getItem(key);
    return value ? JSON.parse(value) : defaultValue;
  } catch (e) {
    console.warn('localStorage access failed:', e);
    return defaultValue;
  }
}

function setSafeLocalStorage(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (e) {
    console.warn('localStorage write failed:', e);
    return false;
  }
}

let localUsers = getSafeLocalStorage('quiz_users') || [];

// Initialize default test users if none exist
if (localUsers.length === 0) {
  localUsers = [
    { username: 'JuddBryx Cabañal', password: 'admin123', role: 'instructor' },
    { username: 'student1', password: 'pass123', role: 'student' }
  ];
  setSafeLocalStorage('quiz_users', localUsers);
}

// Quiz state
let currentQuizId = null;
let currentQuestionIndex = 0;
let userAnswers = {};

const quizBank = {
    math: {
        title: 'Mathematics Quiz',
        questions: [
            { text: 'What is 7 + 5?', options: ['9','10','12','13'], answer: '12' },
            { text: 'What is 6 × 4?', options: ['20','22','24','28'], answer: '24' },
            { text: 'Square root of 81 is?', options: ['7','8','9','10'], answer: '9' },
            { text: '12 ÷ 3 =?', options: ['2','3','4','5'], answer: '4' }
        ]
    },
    science: {
        title: 'Science Quiz',
        questions: [
            { text: 'H2O is the chemical formula for what?', options: ['Ammonia','Water','Oxygen','Hydrogen'], answer: 'Water' },
            { text: 'Force is measured in?', options: ['Volts','Newtons','Watts','Joules'], answer: 'Newtons' },
            { text: 'The Earth revolves around?', options: ['Moon','Sun','Mars','Venus'], answer: 'Sun' }
        ]
    },
    english: {
        title: 'English Literature',
        questions: [
            { text: 'Which is a noun?', options: ['Run','Blue','Happiness','Quickly'], answer: 'Happiness' },
            { text: 'Antonym of hot?', options: ['Cold','Warm','Heat','Boil'], answer: 'Cold' },
            { text: 'Complete the phrase: A journey of a thousand miles begins with a single ____.', options: ['Step','Jump','Run','Walk'], answer: 'Step' }
        ]
    },
    networks: {
        title: 'Computer Networks',
        questions: [
            { text: 'OSI model has how many layers?', options: ['5','6','7','8'], answer: '7' },
            { text: 'TCP is a protocol for', options: ['File transfer','Video streaming','Reliable communication','Email only'], answer: 'Reliable communication' },
            { text: 'IP stands for', options: ['Internet Provider','Inter Personal','Internet Protocol','Internal Process'], answer: 'Internet Protocol' }
        ]
    }
};

const storedToken = getSafeLocalStorage('quiz_auth_token');
const storedRole = getSafeLocalStorage('quiz_user_role');
const storedUser = getSafeLocalStorage('quiz_user_name');
if (storedToken && storedRole && storedUser) {
    authToken = storedToken;
    currentUserRole = storedRole;
    isAuthenticated = true;
    if (storedRole === 'instructor') {
        const instructorElem = document.getElementById('instructorName');
        if (instructorElem) instructorElem.textContent = storedUser;
        showPage('instructorDashboard');
    } else {
        const studentElem = document.getElementById('studentName');
        if (studentElem) studentElem.textContent = storedUser;
        showPage('studentDashboard');
    }
}
// Page navigation
function showPage(pageId) {
    if (pageId !== 'loginPage' && pageId !== 'signupPage' && !isAuthenticated) {
        alert('Access denied. Please login first.');
        setAriaStatus('Access denied. Login required.');
        return;
    }

    const instructorOnlyPages = ['instructorDashboard', 'createQuizPage', 'analyticsPage'];
    if (instructorOnlyPages.includes(pageId) && currentUserRole !== 'instructor') {
        alert('Access denied. Instructor role required for this page.');
        setAriaStatus('Access denied. Instructor role required.');
        return;
    }

    document.querySelectorAll('.page').forEach(page => {
        page.classList.remove('active');
    });
    document.getElementById(pageId).classList.add('active');
}

function saveLocalUsers() {
    setSafeLocalStorage('quiz_users', localUsers);
}

function findLocalUser(username, password, userType) {
    return localUsers.find(u => u.username === username && u.password === password && u.role === userType);
}

// Login form
document.getElementById('loginForm').addEventListener('submit', function(e) {
    e.preventDefault();
    const username = document.getElementById('username').value.trim();
    const password = document.getElementById('password').value;
    const userType = document.getElementById('userType').value;

    // Try local user first
    const localUser = findLocalUser(username, password, userType);
    if (localUser) {
        isAuthenticated = true;
        currentUserRole = userType;
        authToken = 'local-token';
        setSafeLocalStorage('quiz_auth_token', authToken);
        setSafeLocalStorage('quiz_user_role', userType);
        setSafeLocalStorage('quiz_user_name', username);

        if (userType === 'instructor') {
            document.getElementById('instructorName').textContent = username;
            showPage('instructorDashboard');
            alert(`Welcome, ${username}! You are logged in as instructor.`);
        } else {
            document.getElementById('studentName').textContent = username;
            showPage('studentDashboard');
            alert(`Welcome, ${username}! You are logged in as student.`);
        }

        setAriaStatus('Login successful (local).');
        return;
    }

    // Call backend login endpoint for authentication
    const loginUrl = `${apiBase}/api/login`;

    fetch(loginUrl, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({ username, password, userType })
    })
    .then(response => {
        if (!response.ok) {
            if (response.status === 401) {
                const fallbackUser = localUsers.find(u => u.username === username && u.password === password);
                if (fallbackUser) {
                    isAuthenticated = true;
                    currentUserRole = fallbackUser.role;
                    authToken = 'local-fallback-token';
                    setSafeLocalStorage('quiz_auth_token', authToken);
                    setSafeLocalStorage('quiz_user_role', fallbackUser.role);
                    setSafeLocalStorage('quiz_user_name', username);

                    if (fallbackUser.role === 'instructor') {
                        document.getElementById('instructorName').textContent = username;
                        showPage('instructorDashboard');
                        alert(`Welcome, ${username}! You are logged in as instructor.`);
                    } else {
                        document.getElementById('studentName').textContent = username;
                        showPage('studentDashboard');
                        alert(`Welcome, ${username}! You are logged in as student.`);
                    }

                    setAriaStatus('Login successful (local fallback).');
                    return null;
                }
            }
            return response.json().then(errData => {
                const errMsg = errData?.message || 'Login failed';
                throw new Error(errMsg);
            }).catch(() => {
                throw new Error('Login failed');
            });
        }
        return response.json();
    })
    .then(data => {
        if (!data) return;

        isAuthenticated = true;
        currentUserRole = data.role;
        authToken = data.token;
        setSafeLocalStorage('quiz_auth_token', authToken);
        setSafeLocalStorage('quiz_user_role', data.role);
        setSafeLocalStorage('quiz_user_name', username);

        if (data.role === 'instructor') {
            document.getElementById('instructorName').textContent = username;
            showPage('instructorDashboard');
            alert(`Welcome, ${username}! You are logged in as instructor.`);
        } else {
            document.getElementById('studentName').textContent = username;
            showPage('studentDashboard');
            alert(`Welcome, ${username}! You are logged in as student.`);
        }

        setAriaStatus('Login successful.');
    })
    .catch(err => {
        alert(err.message);
        setAriaStatus('Login failed. Please try again.');
    });
});

// Signup form
const signupForm = document.getElementById('signupForm');
if (signupForm) {
    signupForm.addEventListener('submit', function(e) {
        e.preventDefault();
        const username = document.getElementById('signupUsername').value.trim();
        const password = document.getElementById('signupPassword').value;
        const userType = document.getElementById('signupUserType').value;

        if (!username || !password || !userType) {
            alert('Please fill in all fields.');
            return;
        }

        if (localUsers.find(u => u.username === username)) {
            alert('Username already exists locally. Please choose another.');
            return;
        }

        fetch(`${apiBase}/api/signup`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ username, password, userType })
        })
        .then(response => {
            if (!response.ok) {
                return response.json().then(data => { throw new Error(data.message || 'Signup failed'); });
            }
            return response.json();
        })
        .then(data => {
            localUsers.push({ username, password, role: userType });
            saveLocalUsers();
            alert('Signup successful. Please login now.');
            document.getElementById('signupForm').reset();
            showPage('loginPage');
            setAriaStatus('Signup successful.');
        })
        .catch(err => {
            alert(err.message);
            setAriaStatus('Signup failed. Please try again.');
        });
    });
}

// Page switch links
const switchToSignup = document.getElementById('switchToSignup');
if (switchToSignup) {
    switchToSignup.addEventListener('click', function(e) {
        e.preventDefault();
        showPage('signupPage');
    });
}

const switchToLogin = document.getElementById('switchToLogin');
if (switchToLogin) {
    switchToLogin.addEventListener('click', function(e) {
        e.preventDefault();
        showPage('loginPage');
    });
}

// Logout
function logout() {
    isAuthenticated = false;
    currentUserRole = null;
    authToken = null;
    clearQuizTimer();
    try {
        localStorage.removeItem('quiz_auth_token');
        localStorage.removeItem('quiz_user_role');
        localStorage.removeItem('quiz_user_name');
    } catch (e) {
        console.warn('Could not clear localStorage:', e);
    }
    showPage('loginPage');
    const loginForm = document.getElementById('loginForm');
    if (loginForm) loginForm.reset();
}

// Quiz functions
function renderCurrentQuestion() {
    if (!currentQuizId || !quizBank[currentQuizId]) return;
    const quiz = quizBank[currentQuizId];
    const question = quiz.questions[currentQuestionIndex];

    const total = quiz.questions.length;
    document.getElementById('currentQuestion').textContent = currentQuestionIndex + 1;
    document.getElementById('answeredCount').textContent = Object.keys(userAnswers).length;
    document.getElementById('unansweredCount').textContent = total - Object.keys(userAnswers).length;
    document.getElementById('progressText').textContent = `${currentQuestionIndex + 1} of ${total}`;
    const progressValue = ((currentQuestionIndex + 1) / total) * 100;
    document.getElementById('progressFill').style.width = `${progressValue}%`;

    document.getElementById('questionText').textContent = question.text;
    const optionsContainer = document.getElementById('optionsContainer');
    optionsContainer.innerHTML = '';
    ['a','b','c','d'].forEach((value, idx) => {
        const opt = question.options[idx] || 'N/A';
        const item = document.createElement('label');
        item.className = 'option';
        item.innerHTML = `
            <input type="radio" name="answer" value="${opt}">
            <span class="option-text">${String.fromCharCode(65+idx)}) ${opt}</span>
        `;
        optionsContainer.appendChild(item);
    });

    const selected = userAnswers[currentQuestionIndex];
    if (selected) {
        const radio = optionsContainer.querySelector(`input[value="${selected}"]`);
        if (radio) radio.checked = true;
    }
}

function startQuiz(quizType) {
    if (!quizBank[quizType]) {
        alert('Quiz not available.');
        return;
    }

    currentQuizId = quizType;
    currentQuestionIndex = 0;
    userAnswers = {};
    isSubmittingQuiz = false;

    const quiz = quizBank[quizType];
    document.getElementById('quizTitle').textContent = quiz.title;

    // Populate question navigation buttons
    renderCurrentQuestion();
    
    // Populate question navigation buttons after rendering the first question
    populateQuestionButtons();
    
    // Start quiz timer (30 minutes = 1800 seconds)
    startQuizTimer(1800);
    
    showPage('quizPage');
}

function populateQuestionButtons() {
    const quiz = quizBank[currentQuizId];
    const buttonContainer = document.getElementById('questionButtons');
    if (!buttonContainer) return;
    
    buttonContainer.innerHTML = '';
    quiz.questions.forEach((_, idx) => {
        const btn = document.createElement('button');
        btn.className = 'question-btn';
        btn.textContent = idx + 1;
        btn.setAttribute('aria-label', `Go to question ${idx + 1}`);
        if (idx === currentQuestionIndex) btn.classList.add('active');
        if (userAnswers[idx]) btn.classList.add('answered');
        btn.onclick = () => goToQuestion(idx);
        buttonContainer.appendChild(btn);
    });
}

function goToQuestion(idx) {
    const quiz = quizBank[currentQuizId];
    if (idx >= 0 && idx < quiz.questions.length) {
        storeSelectedAnswer();
        currentQuestionIndex = idx;
        renderCurrentQuestion();
        populateQuestionButtons();
    }
}

function startQuizTimer(seconds) {
    quizTimeRemaining = seconds;
    clearQuizTimer();
    updateTimerDisplay();
    quizTimerInterval = setInterval(() => {
        quizTimeRemaining--;
        updateTimerDisplay();
        if (quizTimeRemaining <= 0) {
            clearQuizTimer();
            alert('Time is up! Quiz submitted.');
            submitQuiz();
        }
    }, 1000);
}

function updateTimerDisplay() {
    const minutes = Math.floor(quizTimeRemaining / 60);
    const seconds = quizTimeRemaining % 60;
    const display = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
    const timerElement = document.getElementById('timerDisplay');
    if (timerElement) timerElement.textContent = display;
}

function clearQuizTimer() {
    if (quizTimerInterval) {
        clearInterval(quizTimerInterval);
        quizTimerInterval = null;
    }
}

function storeSelectedAnswer() {
    const selectedInput = document.querySelector('#optionsContainer input[name="answer"]:checked');
    if (selectedInput) {
        userAnswers[currentQuestionIndex] = selectedInput.value;
    } else {
        delete userAnswers[currentQuestionIndex];
    }
}

function nextQuestion() {
    if (!currentQuizId) return;

    storeSelectedAnswer();
    const quiz = quizBank[currentQuizId];
    if (currentQuestionIndex < quiz.questions.length - 1) {
        currentQuestionIndex++;
        renderCurrentQuestion();
    } else {
        alert('You are at the last question. Submit when ready.');
    }
}

function previousQuestion() {
    if (!currentQuizId) return;

    storeSelectedAnswer();
    if (currentQuestionIndex > 0) {
        currentQuestionIndex--;
        renderCurrentQuestion();
    }
}

function submitQuiz() {
    if (!currentQuizId) return;
    if (isSubmittingQuiz) {
        alert('Submission in progress. Please wait...');
        return;
    }

    isSubmittingQuiz = true;
    storeSelectedAnswer();

    const quiz = quizBank[currentQuizId];
    const total = quiz.questions.length;
    let correct = 0;

    quiz.questions.forEach((q, idx) => {
        if (userAnswers[idx] === q.answer) correct++;
    });

    const scorePercent = Math.round((correct / total) * 100);

    // Submit to server with username
    const username = getSafeLocalStorage('quiz_user_name') || 'Anonymous';
    fetch(`${apiBase}/api/quiz/${currentQuizId}/submit`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({
            answers: userAnswers,
            username: username
        })
    })
    .then(response => {
        if (!response.ok) {
            throw new Error(`Server error: ${response.status}`);
        }
        return response.json();
    })
    .then(data => {
        // Update results display
        document.querySelector('#resultsPage .score-value').textContent = data.score;
        document.getElementById('resultCorrect').textContent = `${data.correct} out of ${total}`;
        document.getElementById('resultWrong').textContent = `${total - data.correct}`;
        document.getElementById('resultFinalScore').textContent = `${data.score}%`;

        const performanceText = data.score >= 60 ? 'Excellent' : 'Needs Improvement';
        const performanceElement = document.getElementById('resultPerformance');
        if (performanceElement) {
            performanceElement.textContent = performanceText;
            performanceElement.className = `result-value performance-${data.score >= 60 ? 'good' : 'poor'}`;
        }

        // Store result ID for viewing answers later
        setSafeLocalStorage('lastQuizResultId', data.resultId);

        clearQuizTimer();
        isSubmittingQuiz = false;
        showPage('resultsPage');
    })
    .catch(err => {
        console.error('Error submitting quiz:', err);
        alert('Error submitting quiz. Please try again.');
        isSubmittingQuiz = false;
    });
}


// Dashboard functions
function goToStudentDashboard() {
    showPage('studentDashboard');
}

function goToInstructorDashboard() {
    showPage('instructorDashboard');
}

function goToCreateQuiz() {
    showPage('createQuizPage');
}

function viewResults(quizType) {
    showPage('analyticsPage');
}

function editQuiz(quizType) {
    showPage('createQuizPage');
}

function viewAnswers() {
    const resultId = localStorage.getItem('lastQuizResultId');
    if (!resultId) {
        alert('No quiz result found. Please take a quiz first.');
        return;
    }

    // Fetch detailed result with answers
    fetch(`${apiBase}/api/result/${resultId}`)
    .then(response => response.json())
    .then(result => {
        displayQuizAnswers(result);
        showPage('answersPage');
    })
    .catch(err => {
        console.error('Error fetching answers:', err);
        alert('Error loading answers. Please try again.');
    });
}

function displayQuizAnswers(result) {
    const answersContainer = document.getElementById('answersContainer');
    if (!answersContainer) return;

    let html = `
        <div class="answers-header">
            <h2>${result.quizId.charAt(0).toUpperCase() + result.quizId.slice(1)} Quiz Results</h2>
            <div class="score-summary">
                <p><strong>Score:</strong> ${result.score}%</p>
                <p><strong>Correct Answers:</strong> ${result.correctAnswers}/${result.totalQuestions}</p>
                <p><strong>Submitted:</strong> ${new Date(result.submittedAt).toLocaleString()}</p>
            </div>
        </div>
        <div class="answers-list">
    `;

    result.questionResults.forEach((qResult, index) => {
        const status = qResult.isCorrect ? 'correct' : 'incorrect';
        const statusText = qResult.isCorrect ? '✓ Correct' : '✗ Incorrect';

        html += `
            <div class="answer-item ${status}">
                <h3>Question ${index + 1}</h3>
                <p class="question-text">${qResult.question}</p>
                <div class="options-review">
                    ${qResult.options.map((option, optIndex) => {
                        const letter = String.fromCharCode(65 + optIndex);
                        let className = '';

                        if (option === qResult.correctAnswer) {
                            className = 'correct-answer';
                        } else if (option === qResult.userAnswer && !qResult.isCorrect) {
                            className = 'wrong-answer';
                        }

                        return `<div class="option ${className}">
                            ${letter}) ${option}
                            ${option === qResult.correctAnswer ? ' ✓' : ''}
                            ${option === qResult.userAnswer && option !== qResult.correctAnswer ? ' ✗' : ''}
                        </div>`;
                    }).join('')}
                </div>
                <div class="answer-summary">
                    <p><strong>Your Answer:</strong> ${qResult.userAnswer || 'Not answered'}</p>
                    <p><strong>Correct Answer:</strong> ${qResult.correctAnswer}</p>
                    <p class="status ${status}">${statusText}</p>
                </div>
            </div>
        `;
    });

    html += `
        </div>
        <div class="answers-actions">
            <button onclick="goToStudentDashboard()" class="btn-secondary">Back to Dashboard</button>
            <button onclick="retakeQuiz('${result.quizId}')" class="btn-primary">Retake Quiz</button>
        </div>
    `;

    answersContainer.innerHTML = html;
}

function viewQuizHistory() {
    const username = localStorage.getItem('quiz_user_name');
    if (!username) {
        alert('Please login first.');
        return;
    }

    fetch(`${apiBase}/api/user/${username}/results`)
    .then(response => response.json())
    .then(data => {
        displayQuizHistory(data);
        showPage('historyPage');
    })
    .catch(err => {
        console.error('Error fetching quiz history:', err);
        alert('Error loading quiz history. Please try again.');
    });
}

function displayQuizHistory(data) {
    const historyContainer = document.getElementById('historyContainer');
    if (!historyContainer) return;

    if (data.results.length === 0) {
        historyContainer.innerHTML = `
            <div class="no-history">
                <h2>Quiz History</h2>
                <p>You haven't taken any quizzes yet.</p>
                <button onclick="goToStudentDashboard()" class="btn-primary">Take a Quiz</button>
            </div>
        `;
        return;
    }

    let html = `
        <div class="history-header">
            <h2>Your Quiz History</h2>
            <p>Total Attempts: ${data.totalAttempts}</p>
        </div>
        <div class="history-list">
    `;

    data.results.forEach(result => {
        const date = new Date(result.submittedAt).toLocaleDateString();
        const time = new Date(result.submittedAt).toLocaleTimeString();
        const status = result.passed ? 'Passed' : 'Failed';
        const statusClass = result.passed ? 'passed' : 'failed';

        html += `
            <div class="history-item">
                <div class="history-info">
                    <h3>${result.quizId.charAt(0).toUpperCase() + result.quizId.slice(1)} Quiz</h3>
                    <p><strong>Score:</strong> ${result.score}% (${result.correctAnswers}/${result.totalQuestions})</p>
                    <p><strong>Date:</strong> ${date} at ${time}</p>
                    <p><strong>Status:</strong> <span class="status ${statusClass}">${status}</span></p>
                </div>
                <div class="history-actions">
                    <button onclick="viewSpecificResult('${result.id}')" class="btn-secondary">View Details</button>
                </div>
            </div>
        `;
    });

    html += `
        </div>
        <div class="history-actions">
            <button onclick="goToStudentDashboard()" class="btn-secondary">Back to Dashboard</button>
        </div>
    `;

    historyContainer.innerHTML = html;
}

function viewSpecificResult(resultId) {
    fetch(`${apiBase}/api/result/${resultId}`)
    .then(response => response.json())
    .then(result => {
        displayQuizAnswers(result);
        showPage('answersPage');
    })
    .catch(err => {
        console.error('Error fetching result:', err);
        alert('Error loading result details. Please try again.');
    });
}

function saveQuiz() {
    // Implement save quiz
    console.log('Save quiz');
    goToInstructorDashboard();
}

function addQuestion() {
    // Implement add question
    console.log('Add question');
}

function removeQuestion(id) {
    // Implement remove question
    console.log('Remove question', id);
}

function retakeQuiz(quizType) {
    startQuiz(quizType);
}

// Video Tutorial Functions
const tutorials = {
    'networks': {
        title: 'Computer Networks Fundamentals',
        description: 'Learn the basics of computer networking including TCP/IP, OSI model, routing, and network security.',
        duration: '45 min',
        videoId: 'iBHZ2pbT2T8', // Sample YouTube video ID
        tags: ['Networks', 'TCP/IP', 'OSI Model', 'Routing']
    },
    'dsa': {
        title: 'Data Structures & Algorithms',
        description: 'Master fundamental data structures and algorithms including arrays, linked lists, trees, sorting, and searching.',
        duration: '60 min',
        videoId: 'sample_video_2',
        tags: ['DSA', 'Algorithms', 'Data Structures', 'Sorting']
    },
    'database': {
        title: 'Database Management Systems',
        description: 'Understanding relational databases, SQL, normalization, and database design principles.',
        duration: '50 min',
        videoId: 'sample_video_3',
        tags: ['Database', 'SQL', 'Normalization', 'DBMS']
    },
    'os': {
        title: 'Operating Systems Concepts',
        description: 'Explore process management, memory management, file systems, and concurrent programming.',
        duration: '55 min',
        videoId: 'sample_video_4',
        tags: ['OS', 'Processes', 'Memory', 'Concurrency']
    },
    'webdev': {
        title: 'Web Development Fundamentals',
        description: 'Learn HTML, CSS, JavaScript, and modern web development frameworks and tools.',
        duration: '40 min',
        videoId: 'sample_video_5',
        tags: ['Web Dev', 'HTML', 'CSS', 'JavaScript']
    },
    'architecture': {
        title: 'Computer Architecture',
        description: 'Study computer organization, CPU design, memory hierarchy, and input/output systems.',
        duration: '50 min',
        videoId: 'sample_video_6',
        tags: ['Architecture', 'CPU', 'Memory', 'I/O']
    }
};

let currentTutorial = null;

function watchTutorial(tutorialId) {
    currentTutorial = tutorialId;
    const tutorial = tutorials[tutorialId];
    
    if (!tutorial) {
        alert('Tutorial not found!');
        return;
    }
    
    // Update tutorial info
    document.getElementById('currentTutorialTitle').textContent = tutorial.title;
    document.getElementById('currentTutorialDescription').textContent = tutorial.description;
    document.getElementById('tutorialDuration').textContent = tutorial.duration;
    
    // Update tutorial tags
    const tagsContainer = document.getElementById('tutorialTags');
    if (tagsContainer && tutorial.tags) {
        tagsContainer.innerHTML = tutorial.tags.map(tag => `<span class="tag">${tag}</span>`).join('');
    }
    
    // Update progress indicator
    const tutorialIds = Object.keys(tutorials);
    const currentIndex = tutorialIds.indexOf(tutorialId) + 1;
    const totalTutorials = tutorialIds.length;
    document.getElementById('tutorialProgress').textContent = `Tutorial ${currentIndex} of ${totalTutorials}`;
    
    // Load video
    loadVideo(tutorial.videoId);
    
    // Show tutorial page
    showPage('tutorialPage');
}

function loadVideo(videoId) {
    const videoContainer = document.getElementById('videoPlayer');
    
    if (videoId.startsWith('sample_')) {
        // Show placeholder for sample videos
        videoContainer.innerHTML = `
            <div class="video-placeholder">
                <div class="video-icon">🎥</div>
                <h3>Video Tutorial</h3>
                <p>This is a placeholder for the ${tutorials[currentTutorial].title} video.</p>
                <p>In a real implementation, you would embed the actual video here.</p>
            </div>
        `;
    } else {
        // Embed YouTube video
        videoContainer.innerHTML = `
            <iframe src="https://www.youtube.com/embed/${videoId}" 
                    title="YouTube video player" 
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" 
                    allowfullscreen>
            </iframe>
        `;
    }
}

function nextTutorial() {
    const tutorialIds = Object.keys(tutorials);
    const currentIndex = tutorialIds.indexOf(currentTutorial);
    const nextIndex = (currentIndex + 1) % tutorialIds.length;
    watchTutorial(tutorialIds[nextIndex]);
}

function previousTutorial() {
    const tutorialIds = Object.keys(tutorials);
    const currentIndex = tutorialIds.indexOf(currentTutorial);
    const prevIndex = currentIndex === 0 ? tutorialIds.length - 1 : currentIndex - 1;
    watchTutorial(tutorialIds[prevIndex]);
}

function goToTutorials() {
    showPage('studentDashboard');
    // Scroll to tutorials section
    setTimeout(() => {
        document.querySelector('.tutorials-section').scrollIntoView({ 
            behavior: 'smooth' 
        });
    }, 100);
}

// Keyboard navigation for tutorial page
document.addEventListener('keydown', function(e) {
    if (document.getElementById('tutorialPage').classList.contains('active')) {
        if (e.key === 'ArrowLeft') {
            e.preventDefault();
            previousTutorial();
        } else if (e.key === 'ArrowRight') {
            e.preventDefault();
            nextTutorial();
        } else if (e.key === 'Escape') {
            e.preventDefault();
            goToStudentDashboard();
        }
    }
});

function setAriaStatus(message) {
    const statusNode = document.getElementById('ariaStatus');
    if (statusNode) {
        statusNode.textContent = message;
    }
}

function handleAction(action, dataset) {
    switch (action) {
        case 'logout':
            logout();
            setAriaStatus('Logged out successfully.');
            break;
        case 'start-quiz':
            startQuiz(dataset.quiz);
            setAriaStatus(`Started ${dataset.quiz || 'selected'} quiz.`);
            break;
        case 'watch-tutorial':
            watchTutorial(dataset.tutorial);
            setAriaStatus(`Watching ${dataset.tutorial || 'selected'} tutorial.`);
            break;
        case 'previous-question':
            previousQuestion();
            setAriaStatus('Moved to the previous question.');
            break;
        case 'next-question':
            nextQuestion();
            setAriaStatus('Moved to the next question.');
            break;
        case 'submit-quiz':
            submitQuiz();
            setAriaStatus('Quiz submitted. Showing results.');
            break;
        case 'view-answers':
            viewAnswers();
            setAriaStatus('Viewing answers.');
            break;
        case 'back-student-dashboard':
            goToStudentDashboard();
            setAriaStatus('Returned to student dashboard.');
            break;
        case 'create-quiz':
            goToCreateQuiz();
            setAriaStatus('Opening create quiz page.');
            break;
        case 'view-results':
            if (dataset.quiz) {
                viewResults(dataset.quiz);
                setAriaStatus(`Viewing results for ${dataset.quiz} quiz.`);
            }
            break;
        case 'edit-quiz':
            if (dataset.quiz) {
                editQuiz(dataset.quiz);
                setAriaStatus(`Editing ${dataset.quiz} quiz.`);
            }
            break;
        default:
            console.warn('Unknown UI action:', action);
            break;
    }
}

document.addEventListener('click', function(event) {
    const button = event.target.closest('button[data-action]');
    if (button) {
        handleAction(button.dataset.action, button.dataset);
    }
});

document.addEventListener('keydown', function(event) {
    const target = event.target;

    if (target.matches('button[data-action]') && (event.key === 'Enter' || event.key === ' ')) {
        event.preventDefault();
        target.click();
    }

    const option = target.closest('.option');
    if (option && (event.key === 'Enter' || event.key === ' ')) {
        event.preventDefault();
        const radio = option.querySelector('input[type="radio"]');
        if (radio) {
            radio.checked = true;
            radio.dispatchEvent(new Event('change', { bubbles: true }));
            setAriaStatus(`Selected option ${option.innerText.trim()}`);
        }
    }
});

// Initialize
document.addEventListener('DOMContentLoaded', function() {
    showPage('loginPage');
});