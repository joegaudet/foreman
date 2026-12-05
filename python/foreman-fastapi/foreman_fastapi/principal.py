"""The fields of a principal: the user or the service of a request.

A principal is a dict ("id", and "api_key" when the token is an API key) or an object with the
attributes `id` and `api_key`.
"""


def _field(principal, name):
    if isinstance(principal, dict):
        return principal.get(name)
    return getattr(principal, name, None)


def principal_id(principal):
    value = _field(principal, "id")
    return None if value is None else str(value)


def principal_api_key(principal):
    value = _field(principal, "api_key")
    return None if value is None else str(value)
