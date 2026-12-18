using Manhattan.Application.Drawings;
using Manhattan.Domain.Geometry;
using Manhattan.Domain.Library;
using SkiaSharp;

namespace Manhattan.Infrastructure.Drawings;

/// <summary>Draws with Skia, in the colours of the viewer, light or dark. It brings its own font, as a server may have none.</summary>
internal sealed class PngRenderer : IDrawingRenderer, IDisposable
{
    private readonly SKTypeface _typeface = LoadFont();

    public byte[] RenderPng(Drawing drawing, double scale, Theme theme = Theme.Light)
    {
        var colors = theme == Theme.Dark ? Dark : Light;
        var bounds = drawing.Bounds;
        using var bitmap = new SKBitmap(Pixels(bounds.Width * scale), Pixels(bounds.Height * scale));
        using var canvas = new SKCanvas(bitmap);
        canvas.Clear(colors[Ink.Background]);
        canvas.Scale((float)scale);
        canvas.Translate((float)-bounds.X, (float)-bounds.Y);
        foreach (var item in drawing.Items)
        {
            Draw(canvas, item, colors);
        }

        canvas.Flush();
        using var png = bitmap.Encode(SKEncodedImageFormat.Png, quality: 100);
        return png.ToArray();
    }

    public void Dispose() => _typeface.Dispose();

    private static int Pixels(double size) => Math.Max(1, (int)Math.Ceiling(size));

    private void Draw(SKCanvas canvas, DrawingItem item, IReadOnlyDictionary<Ink, SKColor> colors)
    {
        switch (item)
        {
            case PathItem path:
                using (var lines = PathOf(path))
                {
                    Paint(colors, path.Fill, path.Stroke, path.StrokeWidth, paint => canvas.DrawPath(lines, paint));
                }

                break;
            case CircleItem circle:
                Paint(colors, circle.Fill, circle.Stroke, circle.StrokeWidth,
                    paint => canvas.DrawCircle(At(circle.Center), (float)circle.Radius, paint));
                break;
            case TextItem text:
                using (var font = new SKFont(_typeface, (float)text.Size) { Subpixel = true, Hinting = SKFontHinting.None })
                {
                    Paint(colors, text.Ink, null, 0, paint => canvas.DrawText(text.Text, At(text.Position), AlignOf(text.Anchor), font, paint));
                }

                break;
            default:
                throw new ArgumentOutOfRangeException(nameof(item));
        }
    }

    private static void Paint(IReadOnlyDictionary<Ink, SKColor> colors, Ink? fill, Ink? stroke, double strokeWidth, Action<SKPaint> draw)
    {
        using var paint = new SKPaint { IsAntialias = true, StrokeCap = SKStrokeCap.Round, StrokeJoin = SKStrokeJoin.Round };
        if (fill is { } inside)
        {
            (paint.Style, paint.Color) = (SKPaintStyle.Fill, colors[inside]);
            draw(paint);
        }

        if (stroke is { } outside)
        {
            (paint.Style, paint.Color, paint.StrokeWidth) = (SKPaintStyle.Stroke, colors[outside], (float)strokeWidth);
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

    /// <summary>As in inks.ts and palette.ts of the viewer.</summary>
    private static readonly Dictionary<Ink, SKColor> Light = new()
    {
        [Ink.Background] = new(0xffffffff),
        [Ink.Grid] = new(0xffe3e7eb),
        [Ink.Ruler] = new(0xfff3f5f7),
        [Ink.RulerText] = new(0xff55606b),
        [Ink.Text] = new(0xff1f2328),
        [Ink.MutedText] = new(0xff4c5a67),
        [Ink.Symbol] = new(0xff22272d),
        [Ink.SymbolBody] = new(0xff8a9ee6),
        [Ink.Wire] = new(0xff000000),
        [Ink.NetName] = new(0xff1d4fb8),
        [Ink.Copper] = new(0xffd9945a),
        [Ink.PlaneCopper] = new(0xffecc9a4),
        [Ink.CopperText] = new(0xff5a2c00),
        [Ink.Lead] = new(0xff777777),
        [Ink.LightBody] = new(0xe69a7444),
        [Ink.DarkBody] = new(0xe6333333),
        [Ink.BlueBody] = new(0xe63c6ea8),
        [Ink.Metal] = new(0xffc4c8cc),
        [Ink.BodyText] = new(0xffffffff),
        [Ink.Good] = new(0xff2b8a3e),
        [Ink.Problem] = new(0xffe02020),
        [Ink.Unused] = new(0xff8b96a3),
        [Ink.Voltage] = new(0xff15803d),
        [Ink.Current] = new(0xffcf5c00),
        [Ink.Power] = new(0xffa21caf),
        [Ink.Warning] = new(0xffb7791f),
        [Ink.Series1] = new(0xff257de0),
        [Ink.Series2] = new(0xfff47230),
        [Ink.Series3] = new(0xff00b894),
        [Ink.Series4] = new(0xfff2a600),
        [Ink.Series5] = new(0xffee7fac),
        [Ink.Series6] = new(0xff008a17),
        [Ink.Series7] = new(0xff6a4ce2),
        [Ink.Series8] = new(0xffec4647),
    };

    private static readonly Dictionary<Ink, SKColor> Dark = new()
    {
        [Ink.Background] = new(0xff16181c),
        [Ink.Grid] = new(0xff262b31),
        [Ink.Ruler] = new(0xff1c1f24),
        [Ink.RulerText] = new(0xff8a939d),
        [Ink.Text] = new(0xffe3e6ea),
        [Ink.MutedText] = new(0xff9aa3ad),
        [Ink.Symbol] = new(0xffd5d9de),
        [Ink.SymbolBody] = new(0xff4f63b8),
        [Ink.Wire] = new(0xffe6e6e6),
        [Ink.NetName] = new(0xff8fb0ff),
        [Ink.Copper] = new(0xffa9693a),
        [Ink.PlaneCopper] = new(0xff5c3d25),
        [Ink.CopperText] = new(0xffffe6cf),
        [Ink.Lead] = new(0xffb4b9bf),
        [Ink.LightBody] = new(0xe6b08a58),
        [Ink.DarkBody] = new(0xe62b2e33),
        [Ink.BlueBody] = new(0xe635649a),
        [Ink.Metal] = new(0xff9aa0a6),
        [Ink.BodyText] = new(0xffffffff),
        [Ink.Good] = new(0xff37a34d),
        [Ink.Problem] = new(0xffff5c5c),
        [Ink.Unused] = new(0xff7b8794),
        [Ink.Voltage] = new(0xff4ade80),
        [Ink.Current] = new(0xfffb923c),
        [Ink.Power] = new(0xffe879f9),
        [Ink.Warning] = new(0xfff0bf4c),
        [Ink.Series1] = new(0xff338ced),
        [Ink.Series2] = new(0xffe76624),
        [Ink.Series3] = new(0xff00a888),
        [Ink.Series4] = new(0xffd28e05),
        [Ink.Series5] = new(0xffe24d8b),
        [Ink.Series6] = new(0xff0aac23),
        [Ink.Series7] = new(0xff9887ef),
        [Ink.Series8] = new(0xffeb6263),
    };

    private static SKTypeface LoadFont()
    {
        using var font = typeof(PngRenderer).Assembly.GetManifestResourceStream("Inter-Medium.ttf");
        return SKTypeface.FromStream(font) ?? throw new InvalidOperationException("The font for screenshots is missing.");
    }
}
