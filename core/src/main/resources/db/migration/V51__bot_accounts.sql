-- Bot accounts: users operated by an AI agent (BINNY). The flag labels the
-- account publicly, and BlogService refuses to let such an account publish a
-- post or change one that is already live. A person has to approve it.
ALTER TABLE users ADD COLUMN is_bot BOOLEAN NOT NULL DEFAULT FALSE;
