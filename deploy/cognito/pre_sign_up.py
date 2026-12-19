"""Cognito pre sign-up trigger: only the owner's Google account may sign up.

Raising denies the sign-up. OWNER_EMAIL comes from Parameter Store through the
function's environment (deploy/terraform/auth.tf), so no address is in the code.
"""

import os


def handler(event, context):
    owner = os.environ.get("OWNER_EMAIL", "").strip().lower()
    attributes = event.get("request", {}).get("userAttributes", {})
    email = attributes.get("email", "").strip().lower()

    if event.get("triggerSource") != "PreSignUp_ExternalProvider":
        raise Exception("sign-up is closed")
    if attributes.get("email_verified", "").strip().lower() == "false":
        raise Exception("this account is not allowed")
    if not owner or email != owner:
        raise Exception("this account is not allowed")
    return event
