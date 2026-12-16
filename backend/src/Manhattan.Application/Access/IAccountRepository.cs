namespace Manhattan.Application.Access;

public interface IAccountRepository
{
    Task<Account?> FindAsync(string issuer, string subject, CancellationToken cancellationToken);

    Task<bool> EmailExistsAsync(string email, CancellationToken cancellationToken);

    Task AddAsync(Account account, CancellationToken cancellationToken);
}
