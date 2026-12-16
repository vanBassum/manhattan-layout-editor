using System.Buffers.Text;
using System.Security.Cryptography;
using System.Text;

namespace Manhattan.Application.Access;

/// <summary>
/// What gives access is 256 random bits. Only its hash is stored, so what is in the database opens nothing.
/// </summary>
internal static class Secret
{
    public static string Create() => Base64Url.EncodeToString(RandomNumberGenerator.GetBytes(32));

    public static byte[] Hash(string secret) => SHA256.HashData(Encoding.UTF8.GetBytes(secret));
}
