const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const path = require('path');
const fs = require('fs');

const app = express();
app.use(cors());
app.use(bodyParser.json());

// Database file paths
const QUIZ_RESULTS_FILE = path.join(__dirname, 'quiz_results.json');
const QUIZ_ANSWERS_FILE = path.join(__dirname, 'quiz_answers.json');

// Initialize database files if they don't exist
if (!fs.existsSync(QUIZ_RESULTS_FILE)) {
    fs.writeFileSync(QUIZ_RESULTS_FILE, JSON.stringify([], null, 2));
}
if (!fs.existsSync(QUIZ_ANSWERS_FILE)) {
    fs.writeFileSync(QUIZ_ANSWERS_FILE, JSON.stringify({}, null, 2));
}

// Database helper functions
function readQuizResults() {
    try {
        return JSON.parse(fs.readFileSync(QUIZ_RESULTS_FILE, 'utf8'));
    } catch (error) {
        console.error('Error reading quiz results:', error);
        return [];
    }
}

function writeQuizResults(results) {
    try {
        fs.writeFileSync(QUIZ_RESULTS_FILE, JSON.stringify(results, null, 2));
    } catch (error) {
        console.error('Error writing quiz results:', error);
    }
}

function readQuizAnswers() {
    try {
        return JSON.parse(fs.readFileSync(QUIZ_ANSWERS_FILE, 'utf8'));
    } catch (error) {
        console.error('Error reading quiz answers:', error);
        return {};
    }
}

function writeQuizAnswers(answers) {
    try {
        fs.writeFileSync(QUIZ_ANSWERS_FILE, JSON.stringify(answers, null, 2));
    } catch (error) {
        console.error('Error writing quiz answers:', error);
    }
}

// Serve frontend assets from the Quiz folder
app.use(express.static(__dirname));

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

// Quiz data with actual questions (matching frontend quizBank)
const quizzes = {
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

// MOCK users: in real app use hashed passwords and DB
const users = [
  { username: 'JuddBryx Cabañal', password: 'admin123', role: 'instructor' },
  { username: 'student1', password: 'pass123', role: 'student' }
];

const authenticatedTokens = {};

function generateToken(username) {
  const token = `${username}-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  authenticatedTokens[token] = { username, createdAt: Date.now() };
  return token;
}

function validateToken(token) {
  return authenticatedTokens[token] ? true : false;
}

function getUsernameFromToken(token) {
  return authenticatedTokens[token]?.username;
}

app.post('/api/signup', (req, res) => {
  const { username, password, userType } = req.body;

  if (!username || !password || !userType) {
    return res.status(400).json({ message: 'Username, password, and user type are required' });
  }

  if (users.find(u => u.username === username)) {
    return res.status(409).json({ message: 'Username already exists' });
  }

  users.push({ username, password, role: userType });
  return res.status(201).json({ message: 'Signup successful' });
});

app.post('/api/login', (req, res) => {
  const { username, password, userType } = req.body;
  let user;

  if (userType) {
    user = users.find(u => u.username === username && u.password === password && u.role === userType);
  } else {
    user = users.find(u => u.username === username && u.password === password);
  }

  if (!user) {
    return res.status(401).json({ message: 'Invalid credentials' });
  }

  const token = generateToken(username);
  return res.json({ username, role: user.role, token, message: 'Login successful' });
});

app.get('/api/quizzes', (req, res) => {
  res.json(Object.keys(quizzes).map(key => ({ id: key, ...quizzes[key] })));
});

app.post('/api/quiz/:id/submit', (req, res) => {
  const quizId = req.params.id;
  const { answers, username, token } = req.body;

  if (!quizzes[quizId]) {
    return res.status(404).json({ message: 'Quiz not found' });
  }

  const quiz = quizzes[quizId];
  const total = quiz.questions.length;
  let correct = 0;
  const questionResults = [];

  // Calculate score and store detailed results
  quiz.questions.forEach((q, idx) => {
    const userAnswer = answers ? answers[idx] : null;
    const isCorrect = userAnswer === q.answer;
    if (isCorrect) correct++;

    questionResults.push({
      questionIndex: idx,
      question: q.text,
      userAnswer: userAnswer,
      correctAnswer: q.answer,
      isCorrect: isCorrect,
      options: q.options
    });
  });

  const scorePercent = Math.round((correct / total) * 100);

  // Store quiz result
  const quizResult = {
    id: Date.now().toString(),
    quizId,
    username: username || 'Anonymous',
    submittedAt: new Date().toISOString(),
    score: scorePercent,
    correctAnswers: correct,
    totalQuestions: total,
    passed: scorePercent >= 60,
    questionResults: questionResults
  };

  const results = readQuizResults();
  results.push(quizResult);
  writeQuizResults(results);

  // Store answers for this quiz if not already stored
  const allAnswers = readQuizAnswers();
  if (!allAnswers[quizId]) {
    allAnswers[quizId] = {
      title: quiz.title,
      questions: quiz.questions.map((q, idx) => ({
        index: idx,
        text: q.text,
        correctAnswer: q.answer,
        options: q.options
      }))
    };
    writeQuizAnswers(allAnswers);
  }

  const result = {
    quizId,
    total,
    answered: Object.keys(answers || {}).length,
    score: scorePercent,
    correct,
    passed: scorePercent >= 60,
    resultId: quizResult.id
  };

  res.json(result);
});

app.get('/api/quiz/:id/results', (req, res) => {
  const quizId = req.params.id;
  if (!quizzes[quizId]) {
    return res.status(404).json({ message: 'Quiz not found' });
  }

  const results = readQuizResults();
  const quizResults = results.filter(r => r.quizId === quizId);

  if (quizResults.length === 0) {
    return res.json({
      quizId,
      averageScore: 0,
      totalSubmissions: 0,
      results: []
    });
  }

  const averageScore = Math.round(quizResults.reduce((sum, r) => sum + r.score, 0) / quizResults.length);

  res.json({
    quizId,
    averageScore,
    totalSubmissions: quizResults.length,
    results: quizResults
  });
});

// Get user's quiz results
app.get('/api/user/:username/results', (req, res) => {
  const username = req.params.username;
  const results = readQuizResults();
  const userResults = results.filter(r => r.username === username);

  res.json({
    username,
    totalAttempts: userResults.length,
    results: userResults
  });
});

// Get specific quiz result with answers
app.get('/api/result/:resultId', (req, res) => {
  const resultId = req.params.resultId;
  const results = readQuizResults();
  const result = results.find(r => r.id === resultId);

  if (!result) {
    return res.status(404).json({ message: 'Result not found' });
  }

  res.json(result);
});

// Get quiz answers for review
app.get('/api/quiz/:id/answers', (req, res) => {
  const quizId = req.params.id;
  const answers = readQuizAnswers();

  if (!answers[quizId]) {
    return res.status(404).json({ message: 'Quiz answers not found' });
  }

  res.json(answers[quizId]);
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log(`Quiz backend API running on http://localhost:${PORT}`);
});