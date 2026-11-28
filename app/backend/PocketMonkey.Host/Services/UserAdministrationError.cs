namespace PocketMonkey.Host.Services;

public enum UserAdministrationError
{
    InvalidUser,
    InvalidUsername,
    InvalidDisplayName,
    InvalidPassword,
    InvalidLanguage,
    InvalidTheme,
    NotFound,
    LastManager,
    AlreadyInitialized
}