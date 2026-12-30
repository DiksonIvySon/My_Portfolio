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

// ── Branded emails (EmailJS) ──────────────────────────────────
// These are public IDs, not passwords. Never put the EmailJS private key here.
// The designs are in the email-templates folder.
const EMAILJS = {
    serviceId:        'service_yjh3pv5',
    publicKey:        '1KvQ6J53dG0WQH9M7',
    thankYouTemplate: 'template_w6r20ss',   // goes to the person who wrote
    enquiryTemplate:  'template_dzvpzuj'    // comes to me; if it fails, Web3Forms delivers instead
};

async function sendEmailJS(templateId, params) {
    const response = await fetch('https://api.emailjs.com/api/v1.0/email/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(10000),
        body: JSON.stringify({
            service_id: EMAILJS.serviceId,
            template_id: templateId,
            user_id: EMAILJS.publicKey,
            template_params: params
        })
    });
    if (!response.ok) throw new Error(await response.text());
}

// Returns true once the branded enquiry is sent. On false, Web3Forms takes over.
async function sendEnquiry(name, email, subject, message) {
    if (!EMAILJS.enquiryTemplate || form.elements.botcheck.checked) return false;
    try {
        await sendEmailJS(EMAILJS.enquiryTemplate, {
            name, email, subject, message,
            reply_subject: encodeURIComponent(`Re: ${subject}`),
            time: new Date().toLocaleString('en-ZA', {
                dateStyle: 'full', timeStyle: 'short', timeZone: 'Africa/Johannesburg'
            })
        });
        return true;
    } catch (err) {
        console.warn('Branded enquiry was not sent, using Web3Forms:', err);
        return false;
    }
}

async function sendThankYou(name, email) {
    // The enquiry has already arrived by now, so a failed reply must never look like a failed message
    try {
        await sendEmailJS(EMAILJS.thankYouTemplate, { name, email });
    } catch (err) {
        console.warn('Thank-you email was not sent:', err);
    }
}

async function sendWeb3Forms() {
    const response = await fetch('https://api.web3forms.com/submit', {
        method: 'POST',
        body: new FormData(form)
    });
    const result = await response.json();
    if (!result.success) throw new Error(result.message || 'Submission failed');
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

    const name  = nameInput.value.trim();
    const email = emailInput.value.trim();

    try {
        const branded = await sendEnquiry(name, email, subjectInput.value.trim(), messageInput.value.trim());
        if (!branded) await sendWeb3Forms();

        form.style.display         = 'none';
        successPopup.style.display = 'block';

        // EmailJS accepts one email per second
        setTimeout(() => sendThankYou(name, email), EMAILJS.enquiryTemplate ? 1500 : 0);
    } catch (err) {
        console.error('Contact form error:', err);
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
