using BenchmarkDotNet.Running;

// The benchmarks themselves come with WP-L (docs/parallelle-werkpakketten.md).
BenchmarkSwitcher.FromAssembly(typeof(Program).Assembly).Run(args);
