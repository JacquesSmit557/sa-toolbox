"""Stand ins for smtplib, so the tests never open a socket.

FakeSMTP records what it was asked to do. ForbiddenSMTP fails the test if it is
constructed at all, which is how the dry run is held to its promise.
"""


class FakeSMTP:
    """Records the calls a send makes. Patched over smtplib.SMTP."""

    sessions = []

    def __init__(self, host, port, timeout=None, context=None):
        self.host = host
        self.port = port
        self.timeout = timeout
        self.context = context
        self.secure = context is not None
        self.logins = []
        self.messages = []
        self.closed = False
        FakeSMTP.sessions.append(self)

    def __enter__(self):
        return self

    def __exit__(self, *details):
        self.closed = True
        return False

    def starttls(self, context=None):
        self.secure = True

    def login(self, user, password):
        self.logins.append((user, password))

    def send_message(self, message):
        self.messages.append(message)

    @classmethod
    def reset(cls):
        cls.sessions = []

    @classmethod
    def only(cls):
        assert len(cls.sessions) == 1, f"expected one session, got {len(cls.sessions)}"
        return cls.sessions[0]


class FakeSMTPSSL(FakeSMTP):
    """Patched over smtplib.SMTP_SSL. Implicitly secure from the start."""

    def __init__(self, host, port, timeout=None, context=None):
        super().__init__(host, port, timeout=timeout, context=context)
        self.secure = True


class ForbiddenSMTP:
    """Any attempt to construct this fails the test that allowed it."""

    def __init__(self, *args, **kwargs):
        raise AssertionError("a connection was opened when none should have been")
