using System;
using System.Collections.Generic;
using System.Linq;

namespace Notes
{
    class Program
    {
        static int whole = 1;
        static double decimals = 2.5;

        static void Main(string[] args)
        {
            var items = new List<string> { "alpha", "beta", "gamma" };
            foreach (var item in items)
            {
                Console.WriteLine($"Item: {item}");
            }
            if (items.Count > 2)
            {
                PrintSummary(items);
            }
            else
            {
                Console.WriteLine("Not enough items");
            }
        }

        static void PrintSummary(List<string> items)
        {
            string text = string.Join(", ", items.Select(i => i.ToUpper()));
            Console.WriteLine("Summary: " + text);
            // Makes it so { braces } in comments do not count
        }
    }
}
