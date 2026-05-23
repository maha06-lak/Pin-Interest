const rand = Math.floor(Math.random() * 100000);
const signupData = {
  name: `Test User ${rand}`,
  username: `testuser_${rand}`,
  email: `test_${rand}@example.com`,
  password: 'password123'
};

async function verify() {
  console.log('Sending register request...');
  const regRes = await fetch('http://localhost:4000/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(signupData)
  });

  const regData = await regRes.json();
  if (!regRes.ok) {
    throw new Error(`Register failed: ${JSON.stringify(regData)}`);
  }
  console.log('Registration successful:', regData.user.username);

  console.log('\nSending login request...');
  const loginRes = await fetch('http://localhost:4000/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      identifier: signupData.email,
      password: signupData.password
    })
  });

  const loginData = await loginRes.json();
  if (!loginRes.ok) {
    throw new Error(`Login failed: ${JSON.stringify(loginData)}`);
  }
  console.log('Login successful for:', loginData.user.email);
}

verify().catch(err => {
  console.error('Verification failed:', err);
});
