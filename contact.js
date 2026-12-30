// ── DOM refs ─────────────────────────────────────────────────
const form           = document.getElementById('form');
const nameInput      = document.getElementById('name');
const emailInput     = document.getElementById('email');
const subjectInput   = document.getElementById('subjectLine');
const messageInput   = document.getElementById('message');
const emailSubject   = document.getElementById('email-subject');

const nameError      = document.getElementById('name_error');
const emailError     = document.getElementById('email_error');
const subjectError   = document.getElementById('subjectLine_error');
const messageError   = document.getElementById('message_error');

const successPopup   = document.getElementById('successful-form-popup');
const sendAnotherBtn = document.getElementById('sendAnotherEmail');
const submitBtn      = document.getElementById('submit-btn');
const btnText        = document.getElementById('btn-text');
const btnLoading     = document.getElementById('btn-loading');

// ── Thank-you email to the sender (EmailJS) ───────────────────
// Paste the three values from your EmailJS dashboard. These are public IDs, not
// passwords. Never put the EmailJS private key here. While any value is empty, no reply is sent.
const THANK_YOU = {
    serviceId:  'service_yjh3pv5',
    templateId: 'template_w6r20ss',
    publicKey:  '1KvQ6J53dG0WQH9M7'
};

async function sendThankYou(name, email) {
    if (!THANK_YOU.serviceId || !THANK_YOU.templateId || !THANK_YOU.publicKey) return;

    // Your copy has already arrived by now, so a failed reply must never look like a failed message
    try {
        const response = await fetch('https://api.emailjs.com/api/v1.0/email/send', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                service_id: THANK_YOU.serviceId,
                template_id: THANK_YOU.templateId,
                user_id: THANK_YOU.publicKey,
                template_params: { name, email }
            })
        });
        if (!response.ok) throw new Error(await response.text());
    } catch (err) {
        console.warn('Thank-you email was not sent:', err);
    }
}

// ── Helpers ───────────────────────────────────────────────────
const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function setError(input, errorEl, msg) {
    errorEl.textContent = msg;
    input.classList.add('input-error');
}

function clearError(input, errorEl) {
    errorEl.textContent = '';
    input.classList.remove('input-error');
}

function setLoading(on) {
    submitBtn.disabled       = on;
    btnText.style.display    = on ? 'none'  : 'flex';
    btnLoading.style.display = on ? 'flex'  : 'none';
}

// ── Live clear errors as user types ──────────────────────────
nameInput.addEventListener('input',    () => clearError(nameInput,    nameError));
emailInput.addEventListener('input',   () => clearError(emailInput,   emailError));
subjectInput.addEventListener('input', () => clearError(subjectInput, subjectError));
messageInput.addEventListener('input', () => clearError(messageInput, messageError));

// ── Update email subject dynamically so inbox reads nicely ───
subjectInput.addEventListener('input', () => {
    const val = subjectInput.value.trim();
    emailSubject.value = val
        ? `Portfolio Enquiry: ${val}`
        : 'New Portfolio Enquiry';
});

// ── Form submit ───────────────────────────────────────────────
form.addEventListener('submit', async (e) => {
    e.preventDefault();

    // Validate
    let valid = true;

    if (!nameInput.value.trim()) {
        setError(nameInput, nameError, 'Your name is required.');
        valid = false;
    }
    if (!emailInput.value.trim() || !emailRegex.test(emailInput.value)) {
        setError(emailInput, emailError, 'Please enter a valid email address.');
        valid = false;
    }
    if (!subjectInput.value.trim()) {
        setError(subjectInput, subjectError, 'Please add a subject line.');
        valid = false;
    }
    if (!messageInput.value.trim()) {
        setError(messageInput, messageError, 'Please write a message.');
        valid = false;
    }

    if (!valid) return;

    setLoading(true);

    // Send via Web3Forms
    try {
        const data = new FormData(form);
        const response = await fetch('https://api.web3forms.com/submit', {
            method: 'POST',
            body: data
        });

        const result = await response.json();

        if (result.success) {
            form.style.display         = 'none';
            successPopup.style.display = 'block';
            sendThankYou(nameInput.value.trim(), emailInput.value.trim());
        } else {
            throw new Error(result.message || 'Submission failed');
        }
    } catch (err) {
        console.error('Web3Forms error:', err);
        alert('Something went wrong. Please try again or email me directly at diksonmanganyi179@gmail.com');
    } finally {
        setLoading(false);
    }
});

// ── Reset form ────────────────────────────────────────────────
sendAnotherBtn.addEventListener('click', () => {
    form.reset();
    emailSubject.value = 'New Portfolio Enquiry';

    [nameInput, emailInput, subjectInput, messageInput].forEach(el => el.classList.remove('input-error'));
    [nameError, emailError, subjectError, messageError].forEach(el => el.textContent = '');

    successPopup.style.display = 'none';
    form.style.display         = 'block';
});
