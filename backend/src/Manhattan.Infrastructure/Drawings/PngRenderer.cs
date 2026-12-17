using Manhattan.Application.Drawings;
using Manhattan.Domain.Geometry;
using Manhattan.Domain.Library;
using SkiaSharp;

namespace Manhattan.Infrastructure.Drawings;

/// <summary>Draws with Skia, in light colours. It brings its own font, as a server may have none.</summary>
internal sealed class PngRenderer : IDrawingRenderer, IDisposable
{
    private readonly SKTypeface _typeface = LoadFont();

    public byte[] RenderPng(Drawing drawing, double scale)
    {
        var bounds = drawing.Bounds;
        using var bitmap = new SKBitmap(Pixels(bounds.Width * scale), Pixels(bounds.Height * scale));
        using var canvas = new SKCanvas(bitmap);
        canvas.Clear(ColorOf(Ink.Background));
        canvas.Scale((float)scale);
        canvas.Translate((float)-bounds.X, (float)-bounds.Y);
        foreach (var item in drawing.Items)
        {
            Draw(canvas, item);
        }

        canvas.Flush();
        using var png = bitmap.Encode(SKEncodedImageFormat.Png, quality: 100);
        return png.ToArray();
    }

    public void Dispose() => _typeface.Dispose();

    private static int Pixels(double size) => Math.Max(1, (int)Math.Ceiling(size));

    private void Draw(SKCanvas canvas, DrawingItem item)
    {
        switch (item)
        {
            case PathItem path:
                using (var lines = PathOf(path))
                {
                    Paint(path.Fill, path.Stroke, path.StrokeWidth, paint => canvas.DrawPath(lines, paint));
                }

                break;
            case CircleItem circle:
                Paint(circle.Fill, circle.Stroke, circle.StrokeWidth,
                    paint => canvas.DrawCircle(At(circle.Center), (float)circle.Radius, paint));
                break;
            case TextItem text:
                using (var font = new SKFont(_typeface, (float)text.Size) { Subpixel = true, Hinting = SKFontHinting.None })
                {
                    Paint(text.Ink, null, 0, paint => canvas.DrawText(text.Text, At(text.Position), AlignOf(text.Anchor), font, paint));
                }

                break;
            default:
                throw new ArgumentOutOfRangeException(nameof(item));
        }
    }

    private static void Paint(Ink? fill, Ink? stroke, double strokeWidth, Action<SKPaint> draw)
    {
        using var paint = new SKPaint { IsAntialias = true, StrokeCap = SKStrokeCap.Round, StrokeJoin = SKStrokeJoin.Round };
        if (fill is { } inside)
        {
            (paint.Style, paint.Color) = (SKPaintStyle.Fill, ColorOf(inside));
            draw(paint);
        }

        if (stroke is { } outside)
        {
            (paint.Style, paint.Color, paint.StrokeWidth) = (SKPaintStyle.Stroke, ColorOf(outside), (float)strokeWidth);
            draw(paint);
        }
    }

    private static SKPath PathOf(PathItem item)
    {
        using var path = new SKPathBuilder { FillType = SKPathFillType.EvenOdd };
        foreach (var line in item.Lines)
        {
            path.MoveTo(At(line[0]));
            foreach (var point in line.Skip(1))
            {
                path.LineTo(At(point));
            }

            if (item.Closed)
            {
                path.Close();
            }
        }

        return path.Detach();
    }

    private static SKPoint At(Point point) => new((float)point.X, (float)point.Y);

    private static SKTextAlign AlignOf(TextAnchor anchor) => anchor switch
    {
        TextAnchor.Start => SKTextAlign.Left,
        TextAnchor.Middle => SKTextAlign.Center,
        _ => SKTextAlign.Right,
    };

    private static SKColor ColorOf(Ink ink) => ink switch
    {
        Ink.Background => new(0xffffffff),
        Ink.Grid => new(0xffe3e7eb),
        Ink.Ruler => new(0xfff3f5f7),
        Ink.RulerText => new(0xff55606b),
        Ink.Text => new(0xff1f2328),
        Ink.MutedText => new(0xff4c5a67),
        Ink.Symbol => new(0xff22272d),
        Ink.SymbolBody => new(0xff8a9ee6),
        Ink.Wire => new(0xff000000),
        Ink.NetName => new(0xff1d4fb8),
        Ink.Copper => new(0xffd9945a),
        Ink.PlaneCopper => new(0xffecc9a4),
        Ink.CopperText => new(0xff5a2c00),
        Ink.Lead => new(0xff777777),
        Ink.LightBody => new(0xe69a7444),
        Ink.DarkBody => new(0xe6333333),
        Ink.BlueBody => new(0xe63c6ea8),
        Ink.Metal => new(0xffc4c8cc),
        Ink.BodyText => new(0xffffffff),
        Ink.Good => new(0xff2b8a3e),
        Ink.Problem => new(0xffe02020),
        Ink.Unused => new(0xff8b96a3),
        Ink.Voltage => new(0xff15803d),
        Ink.Current => new(0xffcf5c00),
        Ink.Power => new(0xffa21caf),
        Ink.Warning => new(0xffb7791f),
        Ink.WarningArea => new(0xffffedb8),
        _ => throw new ArgumentOutOfRangeException(nameof(ink)),
    };

    private static SKTypeface LoadFont()
    {
        using var font = typeof(PngRenderer).Assembly.GetManifestResourceStream("Inter-Medium.ttf");
        return SKTypeface.FromStream(font) ?? throw new InvalidOperationException("The font for screenshots is missing.");
    }
}
