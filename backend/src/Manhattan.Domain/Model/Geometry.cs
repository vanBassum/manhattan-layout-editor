namespace Manhattan.Domain.Model;

// All dimensions are in millimetres (types.ts).

public sealed record Point(double X, double Y);

public sealed record Rect(double X, double Y, double W, double H);
